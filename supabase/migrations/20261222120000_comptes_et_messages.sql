-- Break, étape 2 : profils, discussions à deux, groupes, messages, réactions, temps réel.
-- Règle générale : on ne voit que ce à quoi on participe. Les créations sensibles passent par des fonctions.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  handle text not null unique check (handle ~ '^[a-z0-9_]{3,24}$'),
  name text not null check (char_length(btrim(name)) between 1 and 40),
  avatar_url text check (avatar_url ~ '^https://' and char_length(avatar_url) <= 500),
  created_at timestamptz not null default now()
);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('direct', 'group')),
  name text check (char_length(btrim(name)) between 1 and 50),
  avatar_url text check (avatar_url ~ '^https://' and char_length(avatar_url) <= 500),
  direct_key text unique,           -- « uuid:uuid » triés : une seule discussion par paire
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  check ((kind = 'direct') = (direct_key is not null)),
  check ((kind = 'group') = (name is not null))
);
create index on public.conversations (created_by);

create table public.members (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('admin', 'member')),
  joined_at timestamptz not null default now(),
  last_read_at timestamptz not null default now(),
  muted boolean not null default false,
  primary key (conversation_id, user_id)
);
create index on public.members (user_id);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid references public.profiles (id) on delete set null,
  body text check (char_length(body) between 1 and 8000),
  reply_to uuid,
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (body is not null or deleted_at is not null),
  unique (id, conversation_id),
  -- On ne peut citer qu'un message de la même discussion.
  foreign key (reply_to, conversation_id) references public.messages (id, conversation_id) on delete set null (reply_to)
);
create index on public.messages (conversation_id, created_at desc);
create index on public.messages (sender_id);
create index on public.messages (reply_to, conversation_id);

create table public.reactions (
  message_id uuid not null references public.messages (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  emoji text not null check (char_length(emoji) between 1 and 16),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);
create index on public.reactions (user_id);

-- ---------- Aides (contournent RLS, donc hors du schéma exposé) ----------
create function private.is_member(c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members where conversation_id = c and user_id = (select auth.uid()));
$$;
create function private.is_admin(c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members where conversation_id = c and user_id = (select auth.uid()) and role = 'admin');
$$;
create function private.shares_conversation(other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members a join public.members b using (conversation_id)
                 where a.user_id = (select auth.uid()) and b.user_id = other);
$$;
create function private.message_visible(m uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.messages x where x.id = m and x.deleted_at is null and private.is_member(x.conversation_id));
$$;
-- Sujet temps réel « conv:<uuid> » : un texte mal formé est refusé, sans erreur.
create function private.topic_allowed(t text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  if t !~ '^conv:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then return false; end if;
  return private.is_member(substr(t, 6)::uuid);
end $$;

-- ---------- Droits et règles d'accès ----------
alter table public.profiles enable row level security;
alter table public.conversations enable row level security;
alter table public.members enable row level security;
alter table public.messages enable row level security;
alter table public.reactions enable row level security;

revoke all on public.profiles, public.conversations, public.members, public.messages, public.reactions from anon, authenticated;
grant select on public.profiles, public.conversations, public.members, public.messages, public.reactions to authenticated;
grant update (name, handle, avatar_url) on public.profiles to authenticated;
grant update (name, avatar_url) on public.conversations to authenticated;
grant update (muted) on public.members to authenticated;
grant insert (id, conversation_id, sender_id, body, reply_to) on public.messages to authenticated;
grant insert (message_id, user_id, emoji), update (emoji), delete on public.reactions to authenticated;

create policy "voir mon profil et ceux de mes discussions" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or private.shares_conversation(id));
create policy "modifier mon profil" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "voir mes discussions" on public.conversations for select to authenticated using (private.is_member(id));
create policy "un admin modifie son groupe" on public.conversations for update to authenticated
  using (kind = 'group' and private.is_admin(id)) with check (kind = 'group' and private.is_admin(id));
create policy "voir les membres de mes discussions" on public.members for select to authenticated using (private.is_member(conversation_id));
create policy "regler mes notifications" on public.members for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "lire mes messages" on public.messages for select to authenticated using (private.is_member(conversation_id));
create policy "ecrire en mon nom" on public.messages for insert to authenticated
  with check (sender_id = (select auth.uid()) and private.is_member(conversation_id));
create policy "voir les reactions" on public.reactions for select to authenticated using (private.message_visible(message_id));
create policy "reagir" on public.reactions for insert to authenticated
  with check (user_id = (select auth.uid()) and private.message_visible(message_id));
create policy "changer ma reaction" on public.reactions for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and private.message_visible(message_id));
create policy "retirer ma reaction" on public.reactions for delete to authenticated using (user_id = (select auth.uid()));

-- ---------- Fonctions appelées par l'application ----------
create function private.uid() returns uuid language plpgsql stable set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Connexion requise' using errcode = '42501'; end if;
  return auth.uid();
end $$;

-- Recherche par identifiant exact : pas d'annuaire à parcourir.
create function public.find_profile(p_handle text)
returns table (id uuid, handle text, name text, avatar_url text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.handle, p.name, p.avatar_url from public.profiles p
  where private.uid() is not null and p.handle = lower(btrim(p_handle, ' @'));
$$;

create function public.start_direct(p_other uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); k text; c uuid;
begin
  if p_other = me then raise exception 'Choisissez une autre personne' using errcode = '22023'; end if;
  if not exists (select 1 from public.profiles where id = p_other) then raise exception 'Personne introuvable' using errcode = 'P0002'; end if;
  k := least(me::text, p_other::text) || ':' || greatest(me::text, p_other::text);
  insert into public.conversations (kind, direct_key, created_by) values ('direct', k, me)
    on conflict (direct_key) do nothing returning id into c;
  if c is null then select id into c from public.conversations where direct_key = k; end if;
  insert into public.members (conversation_id, user_id) values (c, me), (c, p_other) on conflict do nothing;
  return c;
end $$;

create function public.create_group(p_name text, p_members uuid[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); c uuid;
begin
  if coalesce(cardinality(p_members), 0) not between 1 and 255 then raise exception 'Un groupe compte de 2 à 256 personnes' using errcode = '22023'; end if;
  insert into public.conversations (kind, name, created_by) values ('group', btrim(p_name), me) returning id into c;
  insert into public.members (conversation_id, user_id, role) values (c, me, 'admin');
  insert into public.members (conversation_id, user_id)
    select c, p.id from public.profiles p where p.id = any (p_members) and p.id <> me;
  if not found then raise exception 'Personne introuvable' using errcode = 'P0002'; end if;
  return c;
end $$;

create function public.add_member(p_conversation uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.uid();
  if not private.is_admin(p_conversation) then raise exception 'Réservé aux administrateurs' using errcode = '42501'; end if;
  perform 1 from public.conversations where id = p_conversation for update;  -- évite de dépasser la limite à deux
  if (select count(*) from public.members where conversation_id = p_conversation) >= 256 then raise exception 'Le groupe est complet' using errcode = '22023'; end if;
  insert into public.members (conversation_id, user_id) values (p_conversation, p_user) on conflict do nothing;
end $$;

-- Quitter un groupe, ou en retirer quelqu'un si l'on est administrateur.
create function public.remove_member(p_conversation uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid();
begin
  perform 1 from public.conversations where id = p_conversation and kind = 'group' for update;
  if not found or not private.is_member(p_conversation) then raise exception 'Groupe introuvable' using errcode = 'P0002'; end if;
  if p_user <> me and not private.is_admin(p_conversation) then raise exception 'Réservé aux administrateurs' using errcode = '42501'; end if;
  delete from public.members where conversation_id = p_conversation and user_id = p_user;
  if not exists (select 1 from public.members where conversation_id = p_conversation) then
    delete from public.conversations where id = p_conversation;
  elsif not exists (select 1 from public.members where conversation_id = p_conversation and role = 'admin') then
    update public.members set role = 'admin' where conversation_id = p_conversation
      and user_id = (select user_id from public.members where conversation_id = p_conversation order by joined_at, user_id limit 1);
  end if;
end $$;

create function public.mark_read(p_conversation uuid) returns void
language sql security definer set search_path = '' as $$
  update public.members set last_read_at = now() where conversation_id = p_conversation and user_id = private.uid();
$$;

create function public.delete_message(p_message uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.messages set body = null, deleted_at = now() where id = p_message and sender_id = private.uid() and deleted_at is null;
  if not found then raise exception 'Message introuvable' using errcode = 'P0002'; end if;
  delete from public.reactions where message_id = p_message;
end $$;

-- Liste d'accueil : dernière ligne et nombre de non-lus.
create function public.my_conversations()
returns table (id uuid, kind text, name text, avatar_url text, muted boolean, last_message_at timestamptz,
               last_body text, last_sender uuid, last_deleted boolean, unread bigint)
language sql stable security invoker set search_path = '' as $$
  select c.id, c.kind, c.name, c.avatar_url, m.muted, c.last_message_at, l.body, l.sender_id, l.deleted_at is not null,
    (select count(*) from public.messages x where x.conversation_id = c.id and x.created_at > m.last_read_at and x.sender_id is distinct from m.user_id and x.deleted_at is null)
  from public.members m join public.conversations c on c.id = m.conversation_id
  left join lateral (select * from public.messages x where x.conversation_id = c.id order by x.created_at desc limit 1) l on true
  where m.user_id = (select auth.uid()) order by c.last_message_at desc;
$$;

-- ---------- Déclencheurs ----------
create function private.on_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
declare a text := new.raw_user_meta_data ->> 'avatar_url';
begin
  insert into public.profiles (id, handle, name, avatar_url) values (
    new.id, 'u' || substr(replace(new.id::text, '-', ''), 1, 16),
    coalesce(nullif(btrim(left(btrim(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', '')), 40)), ''), 'Nouveau membre'),
    case when a ~ '^https://' and char_length(a) <= 500 then a end);
  return new;
end $$;
create trigger break_new_user after insert on auth.users for each row execute function private.on_new_user();

-- Prévient chaque membre sur son sujet privé « user:<uuid> ». Le contenu se relit ensuite sous RLS.
create function private.notify_members(c uuid, ev text, payload jsonb) returns void
language sql security definer set search_path = '' as $$
  select realtime.send(payload, ev, 'user:' || user_id, true) from public.members where conversation_id = c;
$$;
create function private.on_message() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then update public.conversations set last_message_at = new.created_at where id = new.conversation_id; end if;
  perform private.notify_members(new.conversation_id, 'message', jsonb_build_object('conversation_id', new.conversation_id, 'message_id', new.id));
  return null;
end $$;
create trigger break_message after insert or update of deleted_at on public.messages for each row execute function private.on_message();

create function private.on_member() returns trigger language plpgsql security definer set search_path = '' as $$
declare r public.members := coalesce(new, old); 
begin
  perform private.notify_members(r.conversation_id, 'members', jsonb_build_object('conversation_id', r.conversation_id));
  if tg_op = 'DELETE' then perform realtime.send(jsonb_build_object('conversation_id', r.conversation_id), 'members', 'user:' || r.user_id, true); end if;
  return null;
end $$;
create trigger break_member after insert or delete or update of last_read_at, role on public.members for each row execute function private.on_member();

create function private.on_reaction() returns trigger language plpgsql security definer set search_path = '' as $$
declare mid uuid := coalesce(new.message_id, old.message_id); c uuid;
begin
  select conversation_id into c from public.messages where id = mid;
  if c is not null then perform private.notify_members(c, 'message', jsonb_build_object('conversation_id', c, 'message_id', mid)); end if;
  return null;
end $$;
create trigger break_reaction after insert or update or delete on public.reactions for each row execute function private.on_reaction();

-- ---------- Temps réel : « user:<moi> » en lecture, « conv:<id> » pour la présence et « écrit… » ----------
create policy "break ecouter" on realtime.messages for select to authenticated
  using ((select realtime.topic()) = 'user:' || (select auth.uid()) or private.topic_allowed((select realtime.topic())));
create policy "break ecrit et presence" on realtime.messages for insert to authenticated
  with check (extension in ('broadcast', 'presence') and private.topic_allowed((select realtime.topic())));

-- ---------- Exécution : seulement les personnes connectées, seulement le nécessaire ----------
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.is_member(uuid), private.is_admin(uuid), private.shares_conversation(uuid), private.message_visible(uuid), private.topic_allowed(text) to authenticated;
revoke execute on function public.find_profile(text), public.start_direct(uuid), public.create_group(text, uuid[]), public.add_member(uuid, uuid),
  public.remove_member(uuid, uuid), public.mark_read(uuid), public.delete_message(uuid), public.my_conversations() from public, anon;
grant execute on function public.find_profile(text), public.start_direct(uuid), public.create_group(text, uuid[]), public.add_member(uuid, uuid),
  public.remove_member(uuid, uuid), public.mark_read(uuid), public.delete_message(uuid), public.my_conversations() to authenticated;
