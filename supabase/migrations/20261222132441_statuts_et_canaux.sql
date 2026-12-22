-- Break, étape 4 : statuts de 24 heures, canaux publics, ménage des fichiers.

-- « other » est-il un contact qui a choisi de me parler ? Il a ouvert notre discussion à deux, ou y a écrit.
-- Connaître l'identifiant de quelqu'un ne suffit donc pas pour voir ses statuts.
create function private.is_contact(other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.conversations c
    where c.direct_key = least((select auth.uid())::text, other::text) || ':' || greatest((select auth.uid())::text, other::text)
      and (c.created_by = other or exists (select 1 from public.messages m where m.conversation_id = c.id and m.sender_id = other)));
$$;

-- ---------- Statuts ----------
create table public.statuses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  body text check (char_length(body) between 1 and 1000),
  bg text check (bg ~ '^#[0-9A-F]{6}$'),
  file_path text, file_name text check (char_length(file_name) between 1 and 255),
  file_type text check (file_type ~ '^(image|video)/[a-z0-9.+-]+$' and char_length(file_type) <= 120),
  file_size bigint check (file_size > 0), file_w int check (file_w between 1 and 100000), file_h int check (file_h between 1 and 100000),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours',
  check (body is not null or file_path is not null),
  check ((file_path is null) = (file_name is null) and (file_path is null) = (file_type is null) and (file_path is null) = (file_size is null)),
  check (file_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}(\.[a-z0-9]{1,8})?$' and file_path like user_id || '/' || user_id || '/%')
);
create index on public.statuses (user_id, created_at);
create index on public.statuses (expires_at);
create index on public.statuses (file_path) where file_path is not null;
create table public.status_views (
  status_id uuid not null references public.statuses (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  viewed_at timestamptz not null default now(),
  primary key (status_id, user_id)
);
create index on public.status_views (user_id);

alter table public.statuses enable row level security;
alter table public.status_views enable row level security;
revoke all on public.statuses, public.status_views from anon, authenticated;
grant select, delete on public.statuses to authenticated;
grant insert (id, user_id, body, bg, file_path, file_name, file_type, file_size, file_w, file_h) on public.statuses to authenticated;
grant select, insert (status_id, user_id) on public.status_views to authenticated;
create policy "voir les statuts de mes contacts" on public.statuses for select to authenticated
  using (user_id = (select auth.uid()) or (expires_at > now() and private.is_contact(user_id)));
create policy "publier mon statut" on public.statuses for insert to authenticated with check (user_id = (select auth.uid()));
create policy "retirer mon statut" on public.statuses for delete to authenticated using (user_id = (select auth.uid()));
create policy "voir les vues" on public.status_views for select to authenticated
  using (user_id = (select auth.uid()) or exists (select 1 from public.statuses s where s.id = status_id and s.user_id = (select auth.uid())));
create policy "marquer comme vu" on public.status_views for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.statuses s where s.id = status_id and s.user_id <> (select auth.uid())));

create function public.status_feed()
returns table (id uuid, user_id uuid, name text, avatar_url text, body text, bg text, file_path text, file_name text, file_type text, file_size bigint, file_w int, file_h int,
               created_at timestamptz, expires_at timestamptz, seen boolean, views bigint)
language sql stable security invoker set search_path = '' as $$
  select s.id, s.user_id, p.name, p.avatar_url, s.body, s.bg, s.file_path, s.file_name, s.file_type, s.file_size, s.file_w, s.file_h, s.created_at, s.expires_at,
    exists (select 1 from public.status_views v where v.status_id = s.id and v.user_id = (select auth.uid())),
    case when s.user_id = (select auth.uid()) then (select count(*) from public.status_views v where v.status_id = s.id) end
  from public.statuses s join public.profiles p on p.id = s.user_id where s.expires_at > now() order by s.created_at;
$$;

create function private.on_status() returns trigger language plpgsql security definer set search_path = '' as $$
declare r public.statuses := coalesce(new, old);
begin
  if tg_op = 'INSERT' and (select count(*) from public.statuses where user_id = r.user_id and expires_at > now()) > 50 then
    raise exception 'Vous avez déjà 50 statuts en cours' using errcode = '22023'; end if;
  if r.expires_at > now() then
    perform realtime.send(jsonb_build_object('user_id', r.user_id), 'status', 'user:' || b.user_id, true)
      from public.members a join public.conversations c on c.id = a.conversation_id and c.kind = 'direct'
      join public.members b on b.conversation_id = c.id and b.user_id <> a.user_id
      where a.user_id = r.user_id and (c.created_by = r.user_id or exists (select 1 from public.messages m where m.conversation_id = c.id and m.sender_id = r.user_id));
  end if;
  return null;
end $$;
create trigger break_status after insert or delete on public.statuses for each row execute function private.on_status();

-- ---------- Canaux : publics pour toute personne connectée, une seule personne publie ----------
create table public.channels (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 50),
  description text check (char_length(description) <= 300),
  created_at timestamptz not null default now(),
  last_post_at timestamptz not null default now()
);
create index on public.channels (owner_id);
create table public.channel_follows (
  channel_id uuid not null references public.channels (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (channel_id, user_id)
);
create index on public.channel_follows (user_id);
create table public.posts (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.channels (id) on delete cascade,
  body text check (char_length(body) between 1 and 8000),
  file_path text, file_name text check (char_length(file_name) between 1 and 255),
  file_type text check (file_type ~ '^[a-z0-9.+-]+/[a-z0-9.+-]+$' and char_length(file_type) <= 120),
  file_size bigint check (file_size > 0), file_w int check (file_w between 1 and 100000), file_h int check (file_h between 1 and 100000),
  created_at timestamptz not null default now(),
  check (body is not null or file_path is not null),
  check ((file_path is null) = (file_name is null) and (file_path is null) = (file_type is null) and (file_path is null) = (file_size is null)),
  check (file_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}(\.[a-z0-9]{1,8})?$' and file_path like channel_id || '/%')
);
create index on public.posts (channel_id, created_at desc);
create index on public.posts (file_path) where file_path is not null;
create table public.post_likes (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  primary key (post_id, user_id)
);
create index on public.post_likes (user_id);

create function private.owns_channel(c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.channels where id = c and owner_id = (select auth.uid()));
$$;
alter table public.channels enable row level security;
alter table public.channel_follows enable row level security;
alter table public.posts enable row level security;
alter table public.post_likes enable row level security;
revoke all on public.channels, public.channel_follows, public.posts, public.post_likes from anon, authenticated;
grant select, delete, update (name, description) on public.channels to authenticated;
grant select, delete, insert (channel_id, user_id) on public.channel_follows to authenticated;
grant select, delete, insert (id, channel_id, body, file_path, file_name, file_type, file_size, file_w, file_h) on public.posts to authenticated;
grant select, delete, insert (post_id, user_id) on public.post_likes to authenticated;
create policy "voir les canaux" on public.channels for select to authenticated using (true);
create policy "modifier mon canal" on public.channels for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "supprimer mon canal" on public.channels for delete to authenticated using (owner_id = (select auth.uid()));
-- La liste des abonnés reste privée : chacun ne voit que ses propres abonnements.
create policy "voir mes abonnements" on public.channel_follows for select to authenticated using (user_id = (select auth.uid()));
create policy "suivre" on public.channel_follows for insert to authenticated with check (user_id = (select auth.uid()) and not private.owns_channel(channel_id));
create policy "ne plus suivre" on public.channel_follows for delete to authenticated using (user_id = (select auth.uid()));
create policy "lire les publications" on public.posts for select to authenticated using (true);
create policy "publier dans mon canal" on public.posts for insert to authenticated with check (private.owns_channel(channel_id));
create policy "retirer ma publication" on public.posts for delete to authenticated using (private.owns_channel(channel_id));
create policy "voir mes mentions j aime" on public.post_likes for select to authenticated using (user_id = (select auth.uid()));
create policy "aimer" on public.post_likes for insert to authenticated with check (user_id = (select auth.uid()));
create policy "ne plus aimer" on public.post_likes for delete to authenticated using (user_id = (select auth.uid()));

create function public.create_channel(p_name text, p_description text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); c uuid;
begin
  if (select count(*) from public.channels where owner_id = me) >= 10 then raise exception 'Dix canaux au maximum par personne' using errcode = '22023'; end if;
  insert into public.channels (owner_id, name, description) values (me, btrim(p_name), nullif(btrim(p_description), '')) returning id into c;
  return c;
end $$;
-- Mes canaux et abonnements, puis des canaux à découvrir. Seuls les totaux d'abonnés sont publics.
create function public.channel_list(p_query text default '', p_id uuid default null)
returns table (id uuid, name text, description text, mine boolean, following boolean, followers bigint, unread bigint, last_post_at timestamptz, last_body text, last_file_type text, last_file_name text)
language sql stable security definer set search_path = '' as $$
  with base as (
    select c.*, c.owner_id = private.uid() as mine, f.user_id is not null as following, f.last_read_at,
      (select count(*) from public.channel_follows x where x.channel_id = c.id) as followers
    from public.channels c left join public.channel_follows f on f.channel_id = c.id and f.user_id = private.uid()
    where strpos(lower(c.name), lower(btrim(coalesce(p_query, '')))) > 0 or c.id = p_id
  ), kept as (
    select * from base where mine or following or base.id = p_id
    union all (select * from base where not mine and not following and base.id is distinct from p_id order by followers desc, last_post_at desc limit 30)
  )
  select k.id, k.name, k.description, k.mine, k.following, k.followers,
    case when k.following then (select count(*) from public.posts p where p.channel_id = k.id and p.created_at > k.last_read_at) else 0 end,
    k.last_post_at, l.body, l.file_type, l.file_name
  from kept k left join lateral (select * from public.posts p where p.channel_id = k.id order by p.created_at desc limit 1) l on true
  order by k.mine desc, k.following desc, case when k.mine or k.following then k.last_post_at end desc, k.followers desc;
$$;
create function public.channel_posts(p_channel uuid, p_before timestamptz default null)
returns table (id uuid, body text, file_path text, file_name text, file_type text, file_size bigint, file_w int, file_h int, created_at timestamptz, likes bigint, liked boolean)
language sql stable security definer set search_path = '' as $$
  select p.id, p.body, p.file_path, p.file_name, p.file_type, p.file_size, p.file_w, p.file_h, p.created_at,
    (select count(*) from public.post_likes x where x.post_id = p.id), exists (select 1 from public.post_likes x where x.post_id = p.id and x.user_id = private.uid())
  from public.posts p where private.uid() is not null and p.channel_id = p_channel and (p_before is null or p.created_at < p_before) order by p.created_at desc limit 20;
$$;
create function public.read_channel(p_channel uuid) returns void
language sql security definer set search_path = '' as $$
  update public.channel_follows set last_read_at = now() where channel_id = p_channel and user_id = private.uid();
$$;
create function private.on_post() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.channels set last_post_at = new.created_at where id = new.channel_id;
  perform realtime.send(jsonb_build_object('channel_id', new.channel_id), 'channel', 'user:' || user_id, true) from public.channel_follows where channel_id = new.channel_id;
  return null;
end $$;
create trigger break_post after insert on public.posts for each row execute function private.on_post();

-- ---------- Fichiers : <discussion | canal | moi>/<moi>/<fichier> ----------
create index on public.messages (file_path) where file_path is not null;
create function private.upload_allowed(n text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare a uuid;
begin
  if n !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f-]{36}/[0-9a-f-]{36}(\.[a-z0-9]{1,8}){0,2}$' or split_part(n, '/', 2) is distinct from auth.uid()::text then return false; end if;
  a := split_part(n, '/', 1)::uuid;
  return a = auth.uid() or private.is_member(a) or private.owns_channel(a);
end $$;
create function public.readable_files(p_paths text[]) returns setof text
language plpgsql stable security definer set search_path = '' as $$
declare n text; a uuid; me uuid := private.uid();
begin
  foreach n in array p_paths[1:200] loop
    continue when n is null or n !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f-]{36}/[0-9a-f-]{36}(\.[a-z0-9]{1,8}){0,2}$';
    a := split_part(n, '/', 1)::uuid;
    if private.is_member(a) or exists (select 1 from public.channels where id = a)
      or exists (select 1 from public.statuses s where s.file_path in (n, regexp_replace(n, '\.jpg$', '')) and (s.user_id = me or (s.expires_at > now() and private.is_contact(s.user_id))))
    then return next n; end if;
  end loop;
end $$;

-- Le registre survit à la suppression d'un compte, pour pouvoir effacer ses fichiers.
alter table public.uploads alter column user_id drop not null, drop constraint uploads_user_id_fkey,
  add constraint uploads_user_id_fkey foreign key (user_id) references public.profiles (id) on delete set null;
create or replace function public.start_upload(p_path text, p_size bigint, p_type text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); gb constant bigint := 1073741824;
begin
  if not private.upload_allowed(p_path) then raise exception 'Fichier refusé' using errcode = '42501'; end if;
  if p_size is null or p_size < 1 or p_size > 5 * gb then raise exception 'La limite est de 5 Go par fichier' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtext('break_uploads'));
  if exists (select 1 from public.uploads where path = p_path and user_id = me and size = p_size and ended_at is null) then return; end if;  -- reprise
  if (select coalesce(sum(size), 0) from public.uploads where user_id = me and created_at > now() - interval '1 day') + p_size > 20 * gb then
    raise exception 'Vous avez atteint la limite de 20 Go par jour' using errcode = '22023'; end if;
  if (select coalesce(sum(size), 0) from public.uploads where ended_at is null) + p_size > 100 * gb then
    raise exception 'Le stockage de Break est plein' using errcode = '22023'; end if;
  insert into public.uploads (path, user_id, size, type) values (p_path, me, p_size, p_type);
end $$;

-- Ménage, réservé au serveur : statuts expirés, envois abandonnés, groupes ou canaux disparus.
create function public.expired_files() returns setof text
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.statuses where expires_at < now();
  return query select u.path from public.uploads u where u.ended_at is null
    and u.created_at < now() - case when split_part(u.path, '/', 1) = split_part(u.path, '/', 2) then interval '25 hours' else interval '2 days' end
    and not exists (select 1 from public.messages x where x.file_path = u.path)
    and not exists (select 1 from public.posts x where x.file_path = u.path)
    and not exists (select 1 from public.statuses x where x.file_path = u.path)
    order by u.created_at limit 50;
end $$;
create function public.files_removed(p_paths text[]) returns void
language sql security definer set search_path = '' as $$ update public.uploads set ended_at = now() where path = any (p_paths) and ended_at is null; $$;

-- ---------- Exécution ----------
revoke execute on function private.is_contact(uuid), private.owns_channel(uuid), private.upload_allowed(text), private.on_status(), private.on_post() from public, anon, authenticated;
grant execute on function private.is_contact(uuid), private.owns_channel(uuid) to authenticated;
revoke execute on function public.status_feed(), public.create_channel(text, text), public.channel_list(text, uuid), public.channel_posts(uuid, timestamptz), public.read_channel(uuid), public.readable_files(text[]) from public, anon;
grant execute on function public.status_feed(), public.create_channel(text, text), public.channel_list(text, uuid), public.channel_posts(uuid, timestamptz), public.read_channel(uuid), public.readable_files(text[]) to authenticated;
revoke execute on function public.expired_files(), public.files_removed(text[]) from public, anon, authenticated;
grant execute on function public.expired_files(), public.files_removed(text[]) to service_role;

-- Toutes les heures, la fonction « fichiers » fait le ménage (extensions absentes des tests locaux).
do $$ begin
  if (select count(*) from pg_available_extensions where name in ('pg_cron', 'pg_net')) = 2 then
    create extension if not exists pg_cron; create extension if not exists pg_net;
    perform cron.schedule('break-menage', '17 * * * *', $c$select net.http_post(url := 'https://ocqsblbvbaaxxorghhtp.supabase.co/functions/v1/fichiers', body := '{"action":"sweep"}'::jsonb)$c$);
  end if;
end $$;
