-- Break : chiffrement de bout en bout des messages écrits, une clé par appareil, sans copie de secours.
-- Le serveur ne garde que des clés publiques et des clés de discussion scellées pour chaque appareil.
create table public.devices (
  id uuid primary key, user_id uuid not null references public.profiles (id) on delete cascade,
  pub text not null check (pub ~ '^[A-Za-z0-9_-]{87}$'), label text not null default 'Appareil' check (char_length(label) between 1 and 60),
  created_at timestamptz not null default now(), seen_at timestamptz not null default now()
);
create index on public.devices (user_id);
create table public.conv_epochs (
  id uuid primary key, conversation_id uuid not null references public.conversations (id) on delete cascade,
  by_user uuid references public.profiles (id) on delete set null, by_device uuid not null, by_pub text not null, created_at timestamptz not null default clock_timestamp()
);
create index on public.conv_epochs (conversation_id, created_at desc);
create index on public.conv_epochs (by_user);
create table public.conv_keys (
  epoch_id uuid not null references public.conv_epochs (id) on delete cascade, device_id uuid not null references public.devices (id) on delete cascade,
  wrapped text not null check (wrapped ~ '^[A-Za-z0-9_-]{60,200}$'), primary key (epoch_id, device_id)
);
create index on public.conv_keys (device_id);
alter table public.devices enable row level security; alter table public.conv_epochs enable row level security; alter table public.conv_keys enable row level security;
revoke all on public.devices, public.conv_epochs, public.conv_keys from anon, authenticated;

alter table public.messages add column enc text check (char_length(enc) <= 45000 and enc ~ '^[A-Za-z0-9_-]+$'), add column ek uuid references public.conv_epochs (id),
  add constraint messages_chiffre check ((enc is null) = (ek is null) and (enc is null or body is null)),
  drop constraint messages_contenu, add constraint messages_contenu check (body is not null or enc is not null or file_path is not null or deleted_at is not null);
create index on public.messages (ek) where ek is not null;
grant insert (enc, ek) on public.messages to authenticated;

-- Appareils qui doivent recevoir la clé d'une discussion ; un appareil muet depuis 90 jours est ignoré.
create function private.conv_devices(c uuid) returns setof public.devices language sql stable security definer set search_path = '' as $$
  select d.* from public.members m join public.devices d on d.user_id = m.user_id where m.conversation_id = c and d.seen_at > now() - interval '90 days'; $$;
create function private.conv_ek(c uuid) returns uuid language sql stable security definer set search_path = '' as $$ select id from public.conv_epochs where conversation_id = c order by created_at desc limit 1; $$;
-- Une clé reste bonne si tous les appareils actuels l'ont, et si personne d'extérieur ne l'a.
create function private.epoch_ok(e uuid, c uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.conv_epochs where id = e and conversation_id = c)
    and not exists (select 1 from private.conv_devices(c) d where not exists (select 1 from public.conv_keys k where k.epoch_id = e and k.device_id = d.id))
    and not exists (select 1 from public.conv_keys k join public.devices d on d.id = k.device_id where k.epoch_id = e and not exists (select 1 from public.members m where m.conversation_id = c and m.user_id = d.user_id)); $$;
create function private.check_enc() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.enc is null then
    if new.body is not null and private.conv_ek(new.conversation_id) is not null then raise exception 'Discussion chiffrée : fermez puis rouvrez Break' using errcode = 'BK004'; end if;
  elsif not exists (select 1 from public.conv_epochs where id = new.ek and conversation_id = new.conversation_id) then raise exception 'Clé inconnue' using errcode = '42501';
  elsif auth.uid() is not null and not private.epoch_ok(new.ek, new.conversation_id) then raise exception 'Les appareils ont changé' using errcode = 'BK001'; end if;
  return new;
end $$;
create trigger break_check_enc before insert on public.messages for each row execute function private.check_enc();

create function public.register_device(p_id uuid, p_pub text, p_label text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); d public.devices;
begin
  select * into d from public.devices where id = p_id for update;
  if d.id is not null then
    if d.user_id <> me or d.pub <> p_pub then raise exception 'Appareil refusé' using errcode = '42501'; end if;
    update public.devices set seen_at = now(), label = left(btrim(p_label), 60) where id = p_id;
    if d.seen_at > now() - interval '90 days' then return; end if;
  else
    insert into public.devices (id, user_id, pub, label) values (p_id, me, p_pub, left(btrim(p_label), 60));
    delete from public.devices where user_id = me and id not in (select x.id from public.devices x where x.user_id = me order by x.seen_at desc, x.id = p_id desc limit 10);
  end if;
  perform realtime.send(jsonb_build_object('user_id', me), 'cles', 'user:' || u.user_id, true) from (select distinct b.user_id from public.members a join public.members b on b.conversation_id = a.conversation_id where a.user_id = me) u;
end $$;
create function public.my_devices() returns table (id uuid, label text, created_at timestamptz, seen_at timestamptz)
language sql stable security definer set search_path = '' as $$ select d.id, d.label, d.created_at, d.seen_at from public.devices d where d.user_id = private.uid() order by d.seen_at desc; $$;
create function public.remove_device(p_id uuid) returns void
language sql security definer set search_path = '' as $$ delete from public.devices where id = p_id and user_id = private.uid(); $$;

create function public.conv_crypto(p_conversation uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare e uuid;
begin
  perform private.uid(); if not private.is_member(p_conversation) then raise exception 'Discussion introuvable' using errcode = 'P0002'; end if;
  e := private.conv_ek(p_conversation);
  return jsonb_build_object('ek', e, 'ok', e is not null and private.epoch_ok(e, p_conversation),
    'ready', not exists (select 1 from public.members m where m.conversation_id = p_conversation and not exists (select 1 from public.devices d where d.user_id = m.user_id and d.seen_at > now() - interval '90 days')),
    'devices', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'user_id', d.user_id, 'pub', d.pub) order by d.id), '[]') from private.conv_devices(p_conversation) d));
end $$;
create function public.new_epoch(p_id uuid, p_conversation uuid, p_device uuid, p_keys jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); d public.devices; want uuid[]; got uuid[];
begin
  if not private.can_write_as(me, p_conversation) then raise exception 'Envoi refusé' using errcode = '42501'; end if;
  select * into d from public.devices where id = p_device and user_id = me; if d.id is null then raise exception 'Appareil inconnu' using errcode = 'BK001'; end if;
  perform 1 from public.conversations where id = p_conversation for update;
  if private.conv_ek(p_conversation) is null and exists (select 1 from public.members m where m.conversation_id = p_conversation and not exists (select 1 from public.devices x where x.user_id = m.user_id)) then raise exception 'Discussion pas encore prête' using errcode = 'BK003'; end if;
  select array_agg(x.id order by x.id) into want from private.conv_devices(p_conversation) x;
  select array_agg((k ->> 'device')::uuid order by (k ->> 'device')::uuid) into got from jsonb_array_elements(p_keys) k;
  if want is distinct from got then raise exception 'Les appareils ont changé' using errcode = 'BK001'; end if;
  insert into public.conv_epochs (id, conversation_id, by_user, by_device, by_pub) values (p_id, p_conversation, me, d.id, d.pub);
  insert into public.conv_keys (epoch_id, device_id, wrapped) select p_id, (k ->> 'device')::uuid, k ->> 'wrapped' from jsonb_array_elements(p_keys) k;
end $$;
create function public.my_key(p_id uuid, p_device uuid) returns table (wrapped text, conversation_id uuid, by_user uuid, by_device uuid, by_pub text)
language sql stable security definer set search_path = '' as $$
  select k.wrapped, e.conversation_id, e.by_user, e.by_device, e.by_pub from public.conv_keys k join public.conv_epochs e on e.id = k.epoch_id join public.devices d on d.id = k.device_id
  where k.epoch_id = p_id and k.device_id = p_device and d.user_id = private.uid(); $$;

-- Les fonctions existantes apprennent le texte chiffré.
create or replace function public.delete_message(p_message uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.messages set body = null, enc = null, ek = null, file_path = null, file_name = null, file_type = null, file_size = null, file_w = null, file_h = null, file_ms = null, file_wave = null, deleted_at = now()
    where id = p_message and sender_id = private.uid() and deleted_at is null;
  if not found then raise exception 'Message introuvable' using errcode = 'P0002'; end if;
  delete from public.reactions where message_id = p_message;
end $$;
create or replace function public.mod_act(p_report uuid, p_action text) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.reports;
begin
  perform private.moderator(); select * into r from public.reports where id = p_report;
  if r.id is null then raise exception 'Signalement introuvable' using errcode = 'P0002'; end if;
  if p_action = 'supprimer' then
    if r.kind = 'message' then update public.messages set body = null, enc = null, ek = null, file_path = null, file_name = null, file_type = null, file_size = null, file_w = null, file_h = null, file_ms = null, file_wave = null, deleted_at = now() where id = r.target_id and deleted_at is null;
    elsif r.kind = 'post' then delete from public.posts where id = r.target_id; elsif r.kind = 'channel' then delete from public.channels where id = r.target_id; elsif r.kind = 'status' then delete from public.statuses where id = r.target_id; elsif r.kind = 'pause' then delete from public.pause_answers where id = r.target_id;
    else raise exception 'Rien à supprimer' using errcode = '22023'; end if;
  elsif p_action = 'suspendre' then
    if r.accused_id is null or exists (select 1 from private.moderators where user_id = r.accused_id) then raise exception 'Ce compte ne peut pas être suspendu' using errcode = '22023'; end if;
    insert into private.suspensions (user_id) values (r.accused_id) on conflict do nothing;
  elsif p_action = 'retablir' then delete from private.suspensions where user_id = r.accused_id; return;
  elsif p_action <> 'classer' then raise exception 'Action inconnue' using errcode = '22023'; end if;
  update public.reports set closed_at = now(), outcome = p_action where id = p_report or (p_action <> 'classer' and kind = r.kind and target_id = r.target_id and closed_at is null);
end $$;
drop function public.report(text, uuid, text, text);
create function public.report(p_kind text, p_target uuid, p_reason text, p_details text default null, p_excerpt text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); who uuid; txt text;
begin
  if (select count(*) from public.reports where reporter_id = me and created_at > now() - interval '1 day') >= 30 then raise exception 'Trop de signalements aujourd’hui' using errcode = '22023'; end if;
  if p_kind = 'user' then select id, name || ' @' || handle || coalesce(' : ' || about, '') into who, txt from public.profiles where id = p_target;
  elsif p_kind = 'message' then select sender_id, case when enc is null then coalesce(body, '') else 'Message chiffré, texte fourni par la personne qui signale : ' || left(coalesce(p_excerpt, ''), 1500) end || coalesce(' [' || file_name || ']', '') into who, txt from public.messages where id = p_target and deleted_at is null and private.is_member(conversation_id);
  elsif p_kind = 'channel' then select owner_id, name || coalesce(' : ' || description, '') into who, txt from public.channels where id = p_target;
  elsif p_kind = 'post' then select c.owner_id, coalesce(p.body, '') || coalesce(' [' || p.file_name || ']', '') into who, txt from public.posts p join public.channels c on c.id = p.channel_id where p.id = p_target;
  elsif p_kind = 'status' then select user_id, coalesce(body, '') || coalesce(' [' || file_name || ']', '') into who, txt from public.statuses where id = p_target and private.is_contact(user_id);
  elsif p_kind = 'pause' then select user_id, coalesce(body, '') || case when file_path is null then '' else ' [photo]' end into who, txt from public.pause_answers where id = p_target and private.is_contact(user_id); end if;
  if who is null or who = me then raise exception 'Contenu introuvable' using errcode = 'P0002'; end if;
  insert into public.reports (reporter_id, accused_id, kind, target_id, reason, details, excerpt) values (me, who, p_kind, p_target, p_reason, nullif(btrim(left(p_details, 500)), ''), left(txt, 2000)) on conflict do nothing;
end $$;
create or replace function public.finish_upload(p_user uuid, p_kind text, p_path text, p_row jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare place uuid := split_part(p_path, '/', 1)::uuid;
begin
  if p_row ->> 'file_path' is distinct from p_path or split_part(p_path, '/', 2) <> p_user::text then raise exception 'Fichier refusé' using errcode = '22023'; end if;
  if p_kind = 'chat' then
    if not private.can_write_as(p_user, place) then raise exception 'Envoi refusé' using errcode = '22023'; end if;
    insert into public.messages (id, conversation_id, sender_id, body, reply_to, file_path, file_name, file_type, file_size, file_w, file_h, file_ms, file_wave, enc, ek, file_r2)
      select r.id, place, p_user, r.body, r.reply_to, p_path, r.file_name, r.file_type, r.file_size, r.file_w, r.file_h, r.file_ms, r.file_wave, r.enc, r.ek, true from jsonb_populate_record(null::public.messages, p_row) r on conflict (id) do nothing;
  elsif p_kind = 'chan' then
    if not private.active(p_user) or not exists (select 1 from public.channels where id = place and owner_id = p_user) then raise exception 'Envoi refusé' using errcode = '22023'; end if;
    insert into public.posts (id, channel_id, body, file_path, file_name, file_type, file_size, file_w, file_h)
      select r.id, place, r.body, p_path, r.file_name, r.file_type, r.file_size, r.file_w, r.file_h from jsonb_populate_record(null::public.posts, p_row) r on conflict (id) do nothing;
  elsif p_kind = 'status' then
    if place <> p_user or not private.active(p_user) then raise exception 'Envoi refusé' using errcode = '22023'; end if;
    insert into public.statuses (id, user_id, body, file_path, file_name, file_type, file_size, file_w, file_h)
      select r.id, p_user, r.body, p_path, r.file_name, r.file_type, r.file_size, r.file_w, r.file_h from jsonb_populate_record(null::public.statuses, p_row) r on conflict (id) do nothing;
  else raise exception 'Envoi inconnu' using errcode = '22023'; end if;
end $$;
drop function public.answer_push(uuid, uuid, uuid, text);
create function public.answer_push(p_user uuid, p_conversation uuid, p_message uuid default null, p_body text default null, p_enc text default null, p_ek uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.members set last_read_at = now() where conversation_id = p_conversation and user_id = p_user;
  if not found then raise exception 'Vous ne faites plus partie de cette discussion' using errcode = '22023'; end if;
  if nullif(btrim(p_body), '') is not null or p_enc is not null then
    if not private.can_write_as(p_user, p_conversation) then raise exception 'Message refusé' using errcode = '22023'; end if;
    insert into public.messages (id, conversation_id, sender_id, body, enc, ek) values (p_message, p_conversation, p_user, case when p_enc is null then btrim(p_body) end, p_enc, p_ek) on conflict (id) do nothing;
  end if;
end $$;
alter table public.push_subs add column device_id uuid references public.devices (id) on delete set null;
create index on public.push_subs (device_id);
drop function public.save_push(text, text, text, boolean);
create function public.save_push(p_endpoint text, p_p256dh text, p_auth text, p_text boolean default null, p_device uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid();
begin
  insert into public.push_subs as s (endpoint, user_id, p256dh, auth, show_text) values (p_endpoint, me, p_p256dh, p_auth, coalesce(p_text, false))
    on conflict (endpoint) do update set show_text = coalesce(p_text, s.user_id = me and s.show_text), user_id = me, p256dh = excluded.p256dh, auth = excluded.auth, created_at = now();
  delete from public.push_subs where user_id = me and endpoint not in (select s.endpoint from public.push_subs s where s.user_id = me order by s.created_at desc limit 10);
  update public.push_subs set device_id = (select id from public.devices where id = p_device and user_id = me) where endpoint = p_endpoint and user_id = me;
end $$;
drop function public.push_targets(text, uuid);
create function public.push_targets(p_kind text, p_id uuid)
returns table (endpoint text, p256dh text, auth text, title text, body text, tag text, url text, icon text, user_id uuid, conversation_id uuid, pre text, mid uuid, enc text, ek uuid, wrapped text, by_device uuid, by_pub text, sender_id uuid)
language sql stable security definer set search_path = '' as $$
  select s.endpoint, s.p256dh, s.auth, case when c.kind = 'group' then c.name else p.name end,
    case when c.kind = 'group' then split_part(p.name, ' ', 1) else '' end || case when s.show_text then case when c.kind = 'group' then ' : ' else '' end
      || left(coalesce(m.body, case when m.enc is not null then 'Nouveau message' when m.file_wave is not null then 'Message vocal' when m.file_type like 'image/%' then 'Photo' when m.file_type like 'video/%' then 'Vidéo' else m.file_name end), 180) else '' end,
    'm:' || c.id, '/?m=' || c.id, case when c.kind = 'group' then c.avatar_url else p.avatar_url end, b.user_id, c.id,
    case when c.kind = 'group' then split_part(p.name, ' ', 1) || ' : ' else '' end, m.id, case when s.show_text then m.enc end, m.ek, k.wrapped, e.by_device, e.by_pub, m.sender_id
  from public.messages m join public.conversations c on c.id = m.conversation_id join public.profiles p on p.id = m.sender_id
  join public.members b on b.conversation_id = c.id and b.user_id <> m.sender_id and not b.muted join public.push_subs s on s.user_id = b.user_id
  left join public.conv_epochs e on e.id = m.ek left join public.conv_keys k on k.epoch_id = m.ek and k.device_id = s.device_id
  where p_kind = 'message' and m.id = p_id and m.deleted_at is null and not exists (select 1 from public.blocks x where x.blocker_id = b.user_id and x.blocked_id = m.sender_id)
  union all
  select s.endpoint, s.p256dh, s.auth, case when c.kind = 'group' then c.name else p.name end,
    case when p_kind = 'missed' then 'Appel manqué' when a.video then 'Appel vidéo entrant' else 'Appel audio entrant' end, 'a:' || a.id, '/?m=' || c.id || case when p_kind = 'call' then '&a=' || a.id else '' end,
    case when c.kind = 'group' then c.avatar_url else p.avatar_url end, b.user_id, c.id, null, null, null, null, null, null, null, null
  from public.calls a join public.conversations c on c.id = a.conversation_id join public.profiles p on p.id = a.started_by
  join public.members b on b.conversation_id = c.id and b.user_id <> a.started_by and not b.muted join public.push_subs s on s.user_id = b.user_id
  where a.id = p_id and ((p_kind = 'call' and a.ended_at is null) or (p_kind = 'missed' and a.ended_at is not null)) and not exists (select 1 from public.blocks x where x.blocker_id = b.user_id and x.blocked_id = a.started_by)
    and not exists (select 1 from public.call_people x where x.call_id = a.id and x.user_id = b.user_id and (x.joined_at is not null or x.declined_at is not null));
$$;
drop function public.my_conversations();
create function public.my_conversations()
returns table (id uuid, kind text, name text, avatar_url text, muted boolean, last_message_at timestamptz,
               last_body text, last_file_type text, last_file_name text, last_file_wave text, last_sender uuid, last_deleted boolean, unread bigint, last_id uuid, last_enc text, last_ek uuid, ek uuid)
language sql stable security invoker set search_path = '' as $$
  select c.id, c.kind, c.name, c.avatar_url, m.muted, c.last_message_at, l.body, l.file_type, l.file_name, l.file_wave, l.sender_id, l.deleted_at is not null,
    (select count(*) from public.messages x where x.conversation_id = c.id and x.created_at > m.last_read_at and x.sender_id is distinct from m.user_id and x.deleted_at is null), l.id, l.enc, l.ek, private.conv_ek(c.id)
  from public.members m join public.conversations c on c.id = m.conversation_id
  left join lateral (select * from public.messages x where x.conversation_id = c.id order by x.created_at desc limit 1) l on true
  where m.user_id = (select auth.uid()) order by c.last_message_at desc;
$$;

revoke execute on function private.conv_devices(uuid), private.conv_ek(uuid), private.epoch_ok(uuid, uuid), private.check_enc() from public, anon, authenticated;
grant execute on function private.conv_ek(uuid) to authenticated;
revoke execute on function public.register_device(uuid, text, text), public.my_devices(), public.remove_device(uuid), public.conv_crypto(uuid), public.new_epoch(uuid, uuid, uuid, jsonb), public.my_key(uuid, uuid), public.report(text, uuid, text, text, text), public.save_push(text, text, text, boolean, uuid), public.my_conversations() from public, anon;
grant execute on function public.register_device(uuid, text, text), public.my_devices(), public.remove_device(uuid), public.conv_crypto(uuid), public.new_epoch(uuid, uuid, uuid, jsonb), public.my_key(uuid, uuid), public.report(text, uuid, text, text, text), public.save_push(text, text, text, boolean, uuid), public.my_conversations() to authenticated;
revoke execute on function public.answer_push(uuid, uuid, uuid, text, text, uuid), public.push_targets(text, uuid) from public, anon, authenticated;
grant execute on function public.answer_push(uuid, uuid, uuid, text, text, uuid), public.push_targets(text, uuid) to service_role;
