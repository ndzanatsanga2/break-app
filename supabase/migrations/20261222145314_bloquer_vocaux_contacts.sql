-- Break : bloquer, signaler et modérer ; messages vocaux ; contacts ; police des statuts ; refuser un appel depuis la notification.

-- ---------- Bloquer ----------
create table public.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id), check (blocker_id <> blocked_id)
);
create index on public.blocks (blocked_id);
alter table public.blocks enable row level security;
revoke all on public.blocks from anon, authenticated;
grant select, delete, insert (blocker_id, blocked_id) on public.blocks to authenticated;
create policy "voir mes blocages" on public.blocks for select to authenticated using (blocker_id = (select auth.uid()));
create policy "bloquer" on public.blocks for insert to authenticated with check (blocker_id = (select auth.uid()));
create policy "debloquer" on public.blocks for delete to authenticated using (blocker_id = (select auth.uid()));

create table private.suspensions (user_id uuid primary key references public.profiles (id) on delete cascade, created_at timestamptz not null default now());
create table private.moderators (user_id uuid primary key references public.profiles (id) on delete cascade);
alter table private.suspensions enable row level security; alter table private.moderators enable row level security;

create function private.blocked(a uuid, b uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.blocks where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a));
$$;
create function private.active(u uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select u is not null and not exists (select 1 from private.suspensions where user_id = u);
$$;
create function private.can_write_as(u uuid, c uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select private.active(u) and exists (select 1 from public.members where conversation_id = c and user_id = u)
    and not exists (select 1 from public.conversations k join public.members o on o.conversation_id = k.id and o.user_id <> u where k.id = c and k.kind = 'direct' and private.blocked(u, o.user_id));
$$;
create function private.can_write(c uuid) returns boolean language sql stable security definer set search_path = '' as $$ select private.can_write_as((select auth.uid()), c); $$;

drop policy "ecrire en mon nom" on public.messages;
create policy "ecrire en mon nom" on public.messages for insert to authenticated with check (sender_id = (select auth.uid()) and private.can_write(conversation_id));
create or replace function private.topic_allowed(t text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  if t !~ '^conv:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then return false; end if;
  return private.can_write(substr(t, 6)::uuid);
end $$;
create or replace function private.is_contact(other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select not private.blocked((select auth.uid()), other) and exists (select 1 from public.conversations c
    where c.direct_key = least((select auth.uid())::text, other::text) || ':' || greatest((select auth.uid())::text, other::text)
      and (c.created_by = other or exists (select 1 from public.messages m where m.conversation_id = c.id and m.sender_id = other)));
$$;
create or replace function public.find_profile(p_handle text)
returns table (id uuid, handle text, name text, avatar_url text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.handle, p.name, p.avatar_url from public.profiles p
  where private.uid() is not null and p.handle = lower(btrim(p_handle, ' @')) and not exists (select 1 from public.blocks b where b.blocker_id = p.id and b.blocked_id = private.uid());
$$;
create or replace function public.start_direct(p_other uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); k text; c uuid;
begin
  if p_other = me then raise exception 'Choisissez une autre personne' using errcode = '22023'; end if;
  k := least(me::text, p_other::text) || ':' || greatest(me::text, p_other::text);
  select id into c from public.conversations where direct_key = k; if c is not null and exists (select 1 from public.members where conversation_id = c and user_id = me) then return c; end if;
  if not exists (select 1 from public.profiles where id = p_other) or exists (select 1 from public.blocks where blocker_id = p_other and blocked_id = me) then raise exception 'Personne introuvable' using errcode = 'P0002'; end if;
  if private.blocked(me, p_other) then raise exception 'Débloquez d’abord cette personne' using errcode = '22023'; end if;
  insert into public.conversations (kind, direct_key, created_by) values ('direct', k, me) on conflict (direct_key) do nothing returning id into c;
  if c is null then select id into c from public.conversations where direct_key = k; end if;
  insert into public.members (conversation_id, user_id) values (c, me), (c, p_other) on conflict do nothing;
  return c;
end $$;
create or replace function public.create_group(p_name text, p_members uuid[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); c uuid;
begin
  if not private.active(me) then raise exception 'Votre compte est suspendu' using errcode = '22023'; end if;
  if coalesce(cardinality(p_members), 0) not between 1 and 255 then raise exception 'Un groupe compte de 2 à 256 personnes' using errcode = '22023'; end if;
  insert into public.conversations (kind, name, created_by) values ('group', btrim(p_name), me) returning id into c;
  insert into public.members (conversation_id, user_id, role) values (c, me, 'admin');
  insert into public.members (conversation_id, user_id) select c, p.id from public.profiles p where p.id = any (p_members) and p.id <> me and not private.blocked(me, p.id);
  if not found then raise exception 'Personne introuvable' using errcode = 'P0002'; end if;
  return c;
end $$;
create or replace function public.add_member(p_conversation uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.uid();
  if not private.is_admin(p_conversation) then raise exception 'Réservé aux administrateurs' using errcode = '42501'; end if;
  if private.blocked(private.uid(), p_user) then raise exception 'Vous ne pouvez pas ajouter cette personne' using errcode = '22023'; end if;
  perform 1 from public.conversations where id = p_conversation for update;
  if (select count(*) from public.members where conversation_id = p_conversation) >= 256 then raise exception 'Le groupe est complet' using errcode = '22023'; end if;
  insert into public.members (conversation_id, user_id) values (p_conversation, p_user) on conflict do nothing;
end $$;
-- Compte suspendu : lecture seule partout.
drop policy "publier mon statut" on public.statuses;
create policy "publier mon statut" on public.statuses for insert to authenticated with check (user_id = (select auth.uid()) and private.active(user_id));
drop policy "publier dans mon canal" on public.posts;
create policy "publier dans mon canal" on public.posts for insert to authenticated with check (private.owns_channel(channel_id) and private.active((select auth.uid())));

-- ---------- Signaler et modérer ----------
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references public.profiles (id) on delete set null,
  accused_id uuid references public.profiles (id) on delete set null,
  kind text not null check (kind in ('user', 'message', 'channel', 'post', 'status')),
  target_id uuid not null,
  reason text not null check (reason in ('spam', 'harcelement', 'violence', 'sexuel', 'mineur', 'arnaque', 'autre')),
  details text check (char_length(details) <= 500),
  excerpt text,                    -- copie du contenu au moment du signalement
  created_at timestamptz not null default now(),
  closed_at timestamptz, outcome text,
  unique (reporter_id, kind, target_id)
);
create index on public.reports (closed_at, created_at);
create index on public.reports (accused_id);
alter table public.reports enable row level security;
revoke all on public.reports from anon, authenticated;

create function public.report(p_kind text, p_target uuid, p_reason text, p_details text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); who uuid; txt text;
begin
  if (select count(*) from public.reports where reporter_id = me and created_at > now() - interval '1 day') >= 30 then raise exception 'Trop de signalements aujourd’hui' using errcode = '22023'; end if;
  if p_kind = 'user' then select id, name || ' @' || handle || coalesce(' : ' || about, '') into who, txt from public.profiles where id = p_target;
  elsif p_kind = 'message' then select sender_id, coalesce(body, '') || coalesce(' [' || file_name || ']', '') into who, txt from public.messages where id = p_target and deleted_at is null and private.is_member(conversation_id);
  elsif p_kind = 'channel' then select owner_id, name || coalesce(' : ' || description, '') into who, txt from public.channels where id = p_target;
  elsif p_kind = 'post' then select c.owner_id, coalesce(p.body, '') || coalesce(' [' || p.file_name || ']', '') into who, txt from public.posts p join public.channels c on c.id = p.channel_id where p.id = p_target;
  elsif p_kind = 'status' then select user_id, coalesce(body, '') || coalesce(' [' || file_name || ']', '') into who, txt from public.statuses where id = p_target and private.is_contact(user_id); end if;
  if who is null or who = me then raise exception 'Contenu introuvable' using errcode = 'P0002'; end if;
  insert into public.reports (reporter_id, accused_id, kind, target_id, reason, details, excerpt) values (me, who, p_kind, p_target, p_reason, nullif(btrim(left(p_details, 500)), ''), left(txt, 2000)) on conflict do nothing;
end $$;
create function private.moderator() returns void language plpgsql stable security definer set search_path = '' as $$
begin if not exists (select 1 from private.moderators where user_id = private.uid()) then raise exception 'Réservé à la modération' using errcode = '42501'; end if; end $$;
create function public.mod_reports() returns table (id uuid, kind text, reason text, details text, excerpt text, created_at timestamptz, reporter text, accused text, accused_handle text, accused_id uuid, suspended boolean, others bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.moderator();
  return query select r.id, r.kind, r.reason, r.details, r.excerpt, r.created_at, a.name, b.name, b.handle, r.accused_id, r.accused_id is not null and not private.active(r.accused_id),
    (select count(*) from public.reports o where o.accused_id = r.accused_id and o.id <> r.id)
    from public.reports r left join public.profiles a on a.id = r.reporter_id left join public.profiles b on b.id = r.accused_id where r.closed_at is null order by r.created_at limit 100;
end $$;
create function public.mod_act(p_report uuid, p_action text) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.reports;
begin
  perform private.moderator(); select * into r from public.reports where id = p_report;
  if r.id is null then raise exception 'Signalement introuvable' using errcode = 'P0002'; end if;
  if p_action = 'supprimer' then
    if r.kind = 'message' then update public.messages set body = null, file_path = null, file_name = null, file_type = null, file_size = null, file_w = null, file_h = null, file_ms = null, file_wave = null, deleted_at = now() where id = r.target_id and deleted_at is null;
    elsif r.kind = 'post' then delete from public.posts where id = r.target_id; elsif r.kind = 'channel' then delete from public.channels where id = r.target_id; elsif r.kind = 'status' then delete from public.statuses where id = r.target_id;
    else raise exception 'Rien à supprimer' using errcode = '22023'; end if;
  elsif p_action = 'suspendre' then
    if r.accused_id is null or exists (select 1 from private.moderators where user_id = r.accused_id) then raise exception 'Ce compte ne peut pas être suspendu' using errcode = '22023'; end if;
    insert into private.suspensions (user_id) values (r.accused_id) on conflict do nothing;
  elsif p_action = 'retablir' then delete from private.suspensions where user_id = r.accused_id; return;
  elsif p_action <> 'classer' then raise exception 'Action inconnue' using errcode = '22023'; end if;
  update public.reports set closed_at = now(), outcome = p_action where id = p_report or (p_action <> 'classer' and kind = r.kind and target_id = r.target_id and closed_at is null);
end $$;

-- ---------- Messages vocaux et police des statuts ----------
alter table public.messages add column file_ms int check (file_ms between 1 and 7200000), add column file_wave text check (file_wave ~ '^[0-9a-z]{8,64}$');
grant insert (file_ms, file_wave) on public.messages to authenticated;
create or replace function public.delete_message(p_message uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.messages set body = null, file_path = null, file_name = null, file_type = null, file_size = null, file_w = null, file_h = null, file_ms = null, file_wave = null, deleted_at = now()
    where id = p_message and sender_id = private.uid() and deleted_at is null;
  if not found then raise exception 'Message introuvable' using errcode = 'P0002'; end if;
  delete from public.reactions where message_id = p_message;
end $$;
alter table public.statuses add column font text check (font in ('unbounded', 'figtree', 'caveat', 'playfair-display', 'bebas-neue', 'pacifico', 'space-mono', 'permanent-marker', 'abril-fatface', 'comfortaa', 'dancing-script'));
grant insert (font) on public.statuses to authenticated;
drop function public.status_feed();
create function public.status_feed()
returns table (id uuid, user_id uuid, name text, avatar_url text, body text, bg text, font text, file_path text, file_name text, file_type text, file_size bigint, file_w int, file_h int,
               created_at timestamptz, expires_at timestamptz, seen boolean, views bigint)
language sql stable security invoker set search_path = '' as $$
  select s.id, s.user_id, p.name, p.avatar_url, s.body, s.bg, s.font, s.file_path, s.file_name, s.file_type, s.file_size, s.file_w, s.file_h, s.created_at, s.expires_at,
    exists (select 1 from public.status_views v where v.status_id = s.id and v.user_id = (select auth.uid())),
    case when s.user_id = (select auth.uid()) then (select count(*) from public.status_views v where v.status_id = s.id) end
  from public.statuses s join public.profiles p on p.id = s.user_id where s.expires_at > now() order by s.created_at;
$$;

-- ---------- Contacts : on compare des empreintes, jamais des adresses en clair, et rien n'est conservé ----------
create table public.settings (user_id uuid primary key references public.profiles (id) on delete cascade, findable boolean not null default true);
alter table public.settings enable row level security;
revoke all on public.settings from anon, authenticated;
grant select, insert (user_id, findable), update (findable) on public.settings to authenticated;
create policy "voir mes reglages" on public.settings for select to authenticated using (user_id = (select auth.uid()));
create policy "creer mes reglages" on public.settings for insert to authenticated with check (user_id = (select auth.uid()));
create policy "changer mes reglages" on public.settings for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create table private.contact_keys (key text not null, user_id uuid not null references auth.users (id) on delete cascade, primary key (key, user_id));
create index on private.contact_keys (user_id);
create table private.match_log (user_id uuid not null references auth.users (id) on delete cascade, day date not null default current_date, n int not null, primary key (user_id, day));
alter table private.contact_keys enable row level security; alter table private.match_log enable row level security;
create function private.key_of(kind text, v text) returns text language sql immutable set search_path = '' as $$ select encode(sha256(convert_to(kind || ':' || v, 'UTF8')), 'hex'); $$;
create function private.on_user_keys() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from private.contact_keys where user_id = new.id;
  if new.email is not null and new.email_confirmed_at is not null then insert into private.contact_keys values (private.key_of('mail', lower(new.email)), new.id) on conflict do nothing; end if;
  if new.phone is not null and new.phone <> '' and new.phone_confirmed_at is not null then insert into private.contact_keys values (private.key_of('tel', regexp_replace(new.phone, '\D', '', 'g')), new.id) on conflict do nothing; end if;
  return new;
end $$;
create trigger break_user_keys after insert or update of email, email_confirmed_at, phone, phone_confirmed_at on auth.users for each row execute function private.on_user_keys();
insert into private.contact_keys select private.key_of('mail', lower(email)), id from auth.users where email is not null and email_confirmed_at is not null on conflict do nothing;
create function public.match_contacts(p_keys text[]) returns table (key text, id uuid, handle text, name text, avatar_url text)
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); cnt int := coalesce(cardinality(p_keys), 0); total int;
begin
  if cnt > 3000 then raise exception 'Trop de contacts à la fois' using errcode = '22023'; end if;
  insert into private.match_log as l (user_id, n) values (me, cnt) on conflict (user_id, day) do update set n = l.n + excluded.n returning l.n into total;
  if total > 15000 then raise exception 'Réessayez demain' using errcode = '22023'; end if;
  return query select k.key, p.id, p.handle, p.name, p.avatar_url from private.contact_keys k join public.profiles p on p.id = k.user_id left join public.settings s on s.user_id = p.id
    where k.key = any (p_keys) and p.id <> me and coalesce(s.findable, true) and not private.blocked(me, p.id);
end $$;
create function public.my_settings() returns table (findable boolean, moderator boolean, suspended boolean, open_reports bigint)
language sql stable security definer set search_path = '' as $$
  select coalesce((select s.findable from public.settings s where s.user_id = private.uid()), true), m.ok, not private.active(private.uid()), case when m.ok then (select count(*) from public.reports where closed_at is null) else 0 end
  from (select exists (select 1 from private.moderators where user_id = private.uid()) as ok) m;
$$;
create function public.my_blocks() returns table (id uuid, handle text, name text, avatar_url text)
language sql stable security definer set search_path = '' as $$ select p.id, p.handle, p.name, p.avatar_url from public.blocks b join public.profiles p on p.id = b.blocked_id where b.blocker_id = private.uid() order by b.created_at desc; $$;

-- ---------- Appels : refuser depuis la notification ----------
create function private.leave_as(me uuid, p_call uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.calls; k text;
begin
  select * into r from public.calls where id = p_call for update;
  if r.id is null or r.ended_at is not null or not exists (select 1 from public.members where conversation_id = r.conversation_id and user_id = me) then return; end if;
  insert into public.call_people (call_id, user_id, declined_at) values (p_call, me, now()) on conflict (call_id, user_id) do update set left_at = coalesce(public.call_people.left_at, now());
  select kind into k from public.conversations where id = r.conversation_id;
  if k = 'direct' or not exists (select 1 from public.call_people where call_id = p_call and joined_at is not null and left_at is null) then update public.calls set ended_at = now() where id = p_call; end if;
end $$;
create or replace function public.leave_call(p_call uuid) returns void language sql security definer set search_path = '' as $$ select private.leave_as(private.uid(), p_call); $$;
create function public.decline_push(p_user uuid, p_call uuid) returns void language sql security definer set search_path = '' as $$ select private.leave_as(p_user, p_call); $$;
create or replace function public.answer_push(p_user uuid, p_conversation uuid, p_message uuid default null, p_body text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.members set last_read_at = now() where conversation_id = p_conversation and user_id = p_user;
  if not found then raise exception 'Vous ne faites plus partie de cette discussion' using errcode = '22023'; end if;
  if nullif(btrim(p_body), '') is not null then
    if not private.can_write_as(p_user, p_conversation) then raise exception 'Message refusé' using errcode = '22023'; end if;
    insert into public.messages (id, conversation_id, sender_id, body) values (p_message, p_conversation, p_user, btrim(p_body)) on conflict (id) do nothing;
  end if;
end $$;
create or replace function public.push_targets(p_kind text, p_id uuid)
returns table (endpoint text, p256dh text, auth text, title text, body text, tag text, url text, icon text, user_id uuid, conversation_id uuid)
language sql stable security definer set search_path = '' as $$
  select s.endpoint, s.p256dh, s.auth, case when c.kind = 'group' then c.name else p.name end,
    case when c.kind = 'group' then split_part(p.name, ' ', 1) else '' end || case when s.show_text then case when c.kind = 'group' then ' : ' else '' end
      || left(coalesce(m.body, case when m.file_wave is not null then 'Message vocal' when m.file_type like 'image/%' then 'Photo' when m.file_type like 'video/%' then 'Vidéo' else m.file_name end), 180) else '' end,
    'm:' || c.id, '/?m=' || c.id, case when c.kind = 'group' then c.avatar_url else p.avatar_url end, b.user_id, c.id
  from public.messages m join public.conversations c on c.id = m.conversation_id join public.profiles p on p.id = m.sender_id
  join public.members b on b.conversation_id = c.id and b.user_id <> m.sender_id and not b.muted join public.push_subs s on s.user_id = b.user_id
  where p_kind = 'message' and m.id = p_id and m.deleted_at is null and not exists (select 1 from public.blocks x where x.blocker_id = b.user_id and x.blocked_id = m.sender_id)
  union all
  select s.endpoint, s.p256dh, s.auth, case when c.kind = 'group' then c.name else p.name end,
    case when p_kind = 'missed' then 'Appel manqué' when a.video then 'Appel vidéo entrant' else 'Appel audio entrant' end, 'a:' || a.id, '/?m=' || c.id || case when p_kind = 'call' then '&a=' || a.id else '' end,
    case when c.kind = 'group' then c.avatar_url else p.avatar_url end, b.user_id, c.id
  from public.calls a join public.conversations c on c.id = a.conversation_id join public.profiles p on p.id = a.started_by
  join public.members b on b.conversation_id = c.id and b.user_id <> a.started_by and not b.muted join public.push_subs s on s.user_id = b.user_id
  where a.id = p_id and ((p_kind = 'call' and a.ended_at is null) or (p_kind = 'missed' and a.ended_at is not null)) and not exists (select 1 from public.blocks x where x.blocker_id = b.user_id and x.blocked_id = a.started_by)
    and not exists (select 1 from public.call_people x where x.call_id = a.id and x.user_id = b.user_id and (x.joined_at is not null or x.declined_at is not null));
$$;
drop function public.my_conversations();
create function public.my_conversations()
returns table (id uuid, kind text, name text, avatar_url text, muted boolean, last_message_at timestamptz,
               last_body text, last_file_type text, last_file_name text, last_file_wave text, last_sender uuid, last_deleted boolean, unread bigint)
language sql stable security invoker set search_path = '' as $$
  select c.id, c.kind, c.name, c.avatar_url, m.muted, c.last_message_at, l.body, l.file_type, l.file_name, l.file_wave, l.sender_id, l.deleted_at is not null,
    (select count(*) from public.messages x where x.conversation_id = c.id and x.created_at > m.last_read_at and x.sender_id is distinct from m.user_id and x.deleted_at is null)
  from public.members m join public.conversations c on c.id = m.conversation_id
  left join lateral (select * from public.messages x where x.conversation_id = c.id order by x.created_at desc limit 1) l on true
  where m.user_id = (select auth.uid()) order by c.last_message_at desc;
$$;

-- ---------- Exécution ----------
revoke execute on all functions in schema private from public, anon;
revoke execute on function private.blocked(uuid, uuid), private.can_write_as(uuid, uuid), private.moderator(), private.key_of(text, text), private.on_user_keys(), private.leave_as(uuid, uuid) from authenticated;
grant execute on function private.can_write(uuid), private.active(uuid) to authenticated;
revoke execute on function public.report(text, uuid, text, text), public.mod_reports(), public.mod_act(uuid, text), public.match_contacts(text[]), public.my_settings(), public.my_blocks(), public.status_feed(), public.my_conversations() from public, anon;
grant execute on function public.report(text, uuid, text, text), public.mod_reports(), public.mod_act(uuid, text), public.match_contacts(text[]), public.my_settings(), public.my_blocks(), public.status_feed(), public.my_conversations() to authenticated;
revoke execute on function public.decline_push(uuid, uuid) from public, anon, authenticated;
grant execute on function public.decline_push(uuid, uuid) to service_role;
