-- Break : les moments. Un fil entre amis (deux personnes qui se sont écrit, sans blocage) : texte, photos, J'aime et commentaires.
create table public.moments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  body text check (char_length(body) <= 2000),
  photos text[] not null default '{}' check (cardinality(photos) <= 9),  -- chemins dans l'espace privé « moments » : <auteur>/<moment>/<photo>.jpg
  created_at timestamptz not null default now(),
  check (char_length(btrim(coalesce(body, ''))) > 0 or cardinality(photos) > 0)
);
create index on public.moments (user_id, created_at desc); create index on public.moments (created_at desc);
create table public.moment_likes (
  moment_id uuid not null references public.moments (id) on delete cascade, user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(), primary key (moment_id, user_id)
);
create index on public.moment_likes (user_id);
create table public.moment_comments (
  id uuid primary key default gen_random_uuid(),
  moment_id uuid not null references public.moments (id) on delete cascade, user_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 500), created_at timestamptz not null default now()
);
create index on public.moment_comments (moment_id, created_at); create index on public.moment_comments (user_id);

-- Moi, ou un ami actif.
create function private.sees(u uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select u = auth.uid() or (private.active(u) and private.friends(u, auth.uid()));
$$;
create function private.moment_visible(m uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.moments where id = m and private.sees(user_id));
$$;
-- Un J'aime ou un commentaire : visible par l'auteur du moment, et par les autres seulement s'il vient d'un de leurs amis.
create function private.reaction_visible(m uuid, u uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.moments x where x.id = m and private.sees(x.user_id) and (x.user_id = auth.uid() or u = x.user_id or private.sees(u)));
$$;
create function private.owns_moment(m uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.moments where id = m and user_id = auth.uid());
$$;
revoke execute on function private.sees(uuid), private.moment_visible(uuid), private.reaction_visible(uuid, uuid), private.owns_moment(uuid) from public, anon;
grant execute on function private.sees(uuid), private.moment_visible(uuid), private.reaction_visible(uuid, uuid), private.owns_moment(uuid) to authenticated;

alter table public.moments enable row level security; alter table public.moment_likes enable row level security; alter table public.moment_comments enable row level security;
revoke all on public.moments, public.moment_likes, public.moment_comments from anon, authenticated;
grant select, delete, insert (id, user_id, body, photos) on public.moments to authenticated;
grant select, delete, insert (moment_id, user_id) on public.moment_likes to authenticated;
grant select, delete, insert (moment_id, user_id, body) on public.moment_comments to authenticated;
create policy "voir les moments" on public.moments for select to authenticated using (private.sees(user_id));
create policy "publier un moment" on public.moments for insert to authenticated with check (user_id = (select auth.uid()) and private.active(user_id));
create policy "retirer mon moment" on public.moments for delete to authenticated using (user_id = (select auth.uid()));
create policy "voir les j'aime" on public.moment_likes for select to authenticated using (private.reaction_visible(moment_id, user_id));
create policy "aimer" on public.moment_likes for insert to authenticated with check (user_id = (select auth.uid()) and private.active(user_id) and private.moment_visible(moment_id));
create policy "ne plus aimer" on public.moment_likes for delete to authenticated using (user_id = (select auth.uid()));
create policy "voir les commentaires" on public.moment_comments for select to authenticated using (private.reaction_visible(moment_id, user_id));
create policy "commenter" on public.moment_comments for insert to authenticated with check (user_id = (select auth.uid()) and private.active(user_id) and private.moment_visible(moment_id));
create policy "retirer un commentaire" on public.moment_comments for delete to authenticated using (user_id = (select auth.uid()) or private.owns_moment(moment_id));

-- Photos : seulement dans le dossier du moment, déposées avant la publication.
create function private.on_moment() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from unnest(new.photos) p where p is null or p !~ ('^' || new.user_id || '/' || new.id || '/[0-9a-f-]{36}\.jpg$')) then raise exception 'Photo refusée' using errcode = '22023'; end if;
  new.created_at := now(); return new;
end $$;
create trigger break_moment before insert on public.moments for each row execute function private.on_moment();
create function private.on_reaction_time() returns trigger language plpgsql set search_path = '' as $$ begin new.created_at := now(); return new; end $$;
create trigger break_time before insert on public.moment_likes for each row execute function private.on_reaction_time();
create trigger break_time before insert on public.moment_comments for each row execute function private.on_reaction_time();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('moments', 'moments', false, 1048576, array['image/jpeg']);
create function private.moment_file(n text, up boolean) returns boolean language plpgsql stable security definer set search_path = '' as $$
declare a uuid; m uuid;
begin
  if n !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f-]{36}\.jpg$' then return false; end if;
  a := split_part(n, '/', 1)::uuid; m := split_part(n, '/', 2)::uuid;
  if up then return a = auth.uid() and private.active(a) and not exists (select 1 from public.moments where id = m); end if;
  return exists (select 1 from public.moments x where x.id = m and x.user_id = a and n = any (x.photos) and private.sees(a));
end $$;
revoke execute on function private.moment_file(text, boolean) from public, anon;
grant execute on function private.moment_file(text, boolean) to authenticated;
create policy "break voir les photos des moments" on storage.objects for select to authenticated using (bucket_id = 'moments' and private.moment_file(name, false));
create policy "break deposer une photo de moment" on storage.objects for insert to authenticated with check (bucket_id = 'moments' and private.moment_file(name, true));
create policy "break retirer mes photos de moments" on storage.objects for delete to authenticated using (bucket_id = 'moments' and split_part(name, '/', 1) = (select auth.uid())::text);

-- L'auteur est prévenu en direct d'un J'aime ou d'un commentaire.
create function private.on_moment_reaction() returns trigger language plpgsql security definer set search_path = '' as $$
declare a uuid := (select user_id from public.moments where id = new.moment_id);
begin
  if a is distinct from new.user_id then perform realtime.send(jsonb_build_object('moment_id', new.moment_id), 'moment', 'user:' || a, true); end if;
  return null;
end $$;
create trigger break_live after insert on public.moment_likes for each row execute function private.on_moment_reaction();
create trigger break_live after insert on public.moment_comments for each row execute function private.on_moment_reaction();
revoke execute on function private.on_moment(), private.on_reaction_time(), private.on_moment_reaction() from public, anon, authenticated;

-- Signaler un moment ou un commentaire, et le supprimer en modération.
alter table public.reports drop constraint reports_kind_check, add constraint reports_kind_check check (kind in ('user', 'message', 'channel', 'post', 'status', 'pause', 'event', 'moment', 'comment'));
create or replace function public.report(p_kind text, p_target uuid, p_reason text, p_details text default null, p_excerpt text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); who uuid; txt text;
begin
  if (select count(*) from public.reports where reporter_id = me and created_at > now() - interval '1 day') >= 30 then raise exception 'Trop de signalements aujourd’hui' using errcode = '22023'; end if;
  if p_kind = 'user' then select id, name || ' @' || handle || coalesce(' : ' || about, '') into who, txt from public.profiles where id = p_target;
  elsif p_kind = 'message' then select sender_id, case when enc is null then coalesce(body, '') else 'Message chiffré, texte fourni par la personne qui signale : ' || left(coalesce(p_excerpt, ''), 1500) end || coalesce(' [' || file_name || ']', '') into who, txt from public.messages where id = p_target and deleted_at is null and private.is_member(conversation_id);
  elsif p_kind = 'channel' then select owner_id, name || coalesce(' : ' || description, '') into who, txt from public.channels where id = p_target;
  elsif p_kind = 'post' then select c.owner_id, coalesce(p.body, '') || coalesce(' [' || p.file_name || ']', '') into who, txt from public.posts p join public.channels c on c.id = p.channel_id where p.id = p_target;
  elsif p_kind = 'status' then select user_id, coalesce(body, '') || coalesce(' [' || file_name || ']', '') into who, txt from public.statuses where id = p_target and private.is_contact(user_id);
  elsif p_kind = 'pause' then select user_id, coalesce(body, '') || case when file_path is null then '' else ' [photo]' end into who, txt from public.pause_answers where id = p_target and private.is_contact(user_id);
  elsif p_kind = 'event' then select user_id, title || ' : ' || coalesce(details, '') || ' (' || place || ')' into who, txt from public.events where id = p_target;
  elsif p_kind = 'moment' then select user_id, coalesce(body, '') || case when cardinality(photos) > 0 then ' [' || cardinality(photos) || ' photo(s)]' else '' end into who, txt from public.moments where id = p_target and private.sees(user_id);
  elsif p_kind = 'comment' then select user_id, body into who, txt from public.moment_comments where id = p_target and private.reaction_visible(moment_id, user_id); end if;
  if who is null or who = me then raise exception 'Contenu introuvable' using errcode = 'P0002'; end if;
  insert into public.reports (reporter_id, accused_id, kind, target_id, reason, details, excerpt) values (me, who, p_kind, p_target, p_reason, nullif(btrim(left(p_details, 500)), ''), left(txt, 2000)) on conflict do nothing;
end $$;
create or replace function public.mod_act(p_report uuid, p_action text) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.reports;
begin
  perform private.moderator(); select * into r from public.reports where id = p_report;
  if r.id is null then raise exception 'Signalement introuvable' using errcode = 'P0002'; end if;
  if p_action = 'supprimer' then
    if r.kind = 'message' then update public.messages set body = null, enc = null, ek = null, file_path = null, file_name = null, file_type = null, file_size = null, file_w = null, file_h = null, file_ms = null, file_wave = null, deleted_at = now() where id = r.target_id and deleted_at is null;
    elsif r.kind = 'post' then delete from public.posts where id = r.target_id; elsif r.kind = 'channel' then delete from public.channels where id = r.target_id; elsif r.kind = 'status' then delete from public.statuses where id = r.target_id; elsif r.kind = 'pause' then delete from public.pause_answers where id = r.target_id; elsif r.kind = 'event' then delete from public.events where id = r.target_id;
    elsif r.kind = 'moment' then delete from public.moments where id = r.target_id; elsif r.kind = 'comment' then delete from public.moment_comments where id = r.target_id;
    else raise exception 'Rien à supprimer' using errcode = '22023'; end if;
  elsif p_action = 'suspendre' then
    if r.accused_id is null or exists (select 1 from private.moderators where user_id = r.accused_id) then raise exception 'Ce compte ne peut pas être suspendu' using errcode = '22023'; end if;
    insert into private.suspensions (user_id) values (r.accused_id) on conflict do nothing;
  elsif p_action = 'retablir' then delete from private.suspensions where user_id = r.accused_id; return;
  elsif p_action <> 'classer' then raise exception 'Action inconnue' using errcode = '22023'; end if;
  update public.reports set closed_at = now(), outcome = p_action where id = p_report or (p_action <> 'classer' and kind = r.kind and target_id = r.target_id and closed_at is null);
end $$;
