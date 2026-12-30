-- Trois corrections de sécurité : appels sans accord, suspension incomplète, plafond de stockage contournable.

-- ---------- 1. Un groupe ne fait sonner que ceux qui l'ont accepté ----------
-- « agreed » est faux quand la personne a été ajoutée par quelqu'un à qui elle n'a jamais écrit. Il devient vrai dès qu'elle écrit dans le groupe.
-- D'ici là, elle voit le groupe et peut rejoindre un appel en cours, mais rien ne sonne.
alter table public.members add column agreed boolean not null default true;

create or replace function public.create_group(p_name text, p_members uuid[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); c uuid;
begin
  if not private.active(me) then raise exception 'Votre compte est suspendu' using errcode = '22023'; end if;
  if coalesce(cardinality(p_members), 0) not between 1 and 255 then raise exception 'Un groupe compte de 2 à 256 personnes' using errcode = '22023'; end if;
  insert into public.conversations (kind, name, created_by) values ('group', btrim(p_name), me) returning id into c;
  insert into public.members (conversation_id, user_id, role) values (c, me, 'admin');
  insert into public.members (conversation_id, user_id, agreed) select c, p.id, private.is_contact(p.id) from public.profiles p where p.id = any (p_members) and p.id <> me and not private.blocked(me, p.id);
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
  insert into public.members (conversation_id, user_id, agreed) values (p_conversation, p_user, private.is_contact(p_user)) on conflict do nothing;
end $$;
create function private.on_agree() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.members set agreed = true where conversation_id = new.conversation_id and user_id = new.sender_id and not agreed;
  return null;
end $$;
create trigger break_agree after insert on public.messages for each row execute function private.on_agree();

-- L'application fait sonner un appel de moins de 45 secondes : sans accord, ou venant d'une personne bloquée, « age » vaut au moins une heure.
create or replace function public.my_calls()
returns table (id uuid, conversation_id uuid, video boolean, started_by uuid, created_at timestamptz, answered_at timestamptz, ended_at timestamptz, age int, joined boolean, declined boolean, live bigint)
language sql stable security invoker set search_path = '' as $$
  select c.id, c.conversation_id, c.video, c.started_by, c.created_at, c.answered_at, c.ended_at,
    extract(epoch from now() - c.created_at)::int + case when m.agreed and not exists (select 1 from public.blocks x where x.blocker_id = m.user_id and x.blocked_id = c.started_by) then 0 else 3600 end,
    coalesce(p.joined_at is not null, false), coalesce(p.declined_at is not null, false),
    (select count(*) from public.call_people x where x.call_id = c.id and x.joined_at is not null and x.left_at is null and x.seen_at > now() - interval '75 seconds')
  from public.members m join public.calls c on c.conversation_id = m.conversation_id and c.created_at >= m.joined_at and (m.cleared_at is null or c.created_at > m.cleared_at)
  left join public.call_people p on p.call_id = c.id and p.user_id = m.user_id
  where m.user_id = (select auth.uid()) and not exists (select 1 from public.call_hides h where h.call_id = c.id and h.user_id = m.user_id) order by c.created_at desc limit 60;
$$;
-- Notifications d'appel : même règle (seul « and b.agreed » change).
create or replace function public.push_targets(p_kind text, p_id uuid)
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
  join public.members b on b.conversation_id = c.id and b.user_id <> a.started_by and not b.muted and b.agreed join public.push_subs s on s.user_id = b.user_id
  where a.id = p_id and ((p_kind = 'call' and a.ended_at is null) or (p_kind = 'missed' and a.ended_at is not null)) and not exists (select 1 from public.blocks x where x.blocker_id = b.user_id and x.blocked_id = a.started_by)
    and not exists (select 1 from public.call_people x where x.call_id = a.id and x.user_id = b.user_id and (x.joined_at is not null or x.declined_at is not null));
$$;

-- ---------- 2. Compte suspendu : lecture seule partout ----------
-- Un seul garde-fou posé sur les tables : il vaut aussi pour les fonctions du serveur, qui ne passent pas par les règles d'accès.
-- Profondeur 1 : l'action vient bien de la personne, pas d'un effet en chaîne (suppression de compte, compteur mis à jour…).
create function private.refuse_suspended() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if pg_trigger_depth() = 1 and (select auth.uid()) is not null and not private.active((select auth.uid())) then
    -- Quitter un groupe reste possible ; en exclure les autres ou changer leurs rôles, non.
    if tg_table_name = 'members' and tg_op <> 'INSERT' then
      if old.user_id = (select auth.uid()) and tg_op = 'DELETE' or not private.is_member(old.conversation_id) then return case when tg_op = 'DELETE' then old else new end; end if;
    end if;
    raise exception 'Votre compte est suspendu' using errcode = '22023';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
do $$ declare t text; begin
  foreach t in array array['conversations', 'channels', 'profiles', 'shops', 'products', 'poll_votes', 'reactions'] loop
    execute format('create trigger break_suspended before insert or update on public.%I for each row execute function private.refuse_suspended()', t); end loop;
  foreach t in array array['calls', 'post_likes', 'pause_likes', 'event_going', 'follows', 'orders', 'reviews', 'uploads', 'scheduled_messages'] loop
    execute format('create trigger break_suspended before insert on public.%I for each row execute function private.refuse_suspended()', t); end loop;
end $$;
create trigger break_suspended before insert or delete or update of role on public.members for each row execute function private.refuse_suspended();
-- Rejoindre un appel ; refuser ou raccrocher reste possible.
create trigger break_suspended before insert or update of joined_at on public.call_people for each row when (new.joined_at is not null) execute function private.refuse_suspended();
create policy "break compte actif pour deposer" on storage.objects as restrictive for insert to authenticated with check (private.active((select auth.uid())));

-- Supprimer son compte ne lève pas la suspension : on garde l'empreinte de l'adresse et du numéro, un an après la suppression au plus.
create table private.suspended_keys (key text primary key, user_id uuid not null, until timestamptz);
create index on private.suspended_keys (user_id);
alter table private.suspended_keys enable row level security;
create function private.on_suspend() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into private.suspended_keys (key, user_id) select k.key, k.user_id from private.contact_keys k where k.user_id = new.user_id
      on conflict (key) do update set user_id = excluded.user_id, until = null;
  elsif exists (select 1 from public.profiles where id = old.user_id) then delete from private.suspended_keys where user_id = old.user_id;           -- rétabli par la modération
  else update private.suspended_keys set until = now() + interval '1 year' where user_id = old.user_id; end if;  -- compte supprimé
  return null;
end $$;
create trigger break_suspend after insert or delete on private.suspensions for each row execute function private.on_suspend();
create function private.on_contact_key() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from private.suspended_keys where until < now();
  if not private.active(new.user_id) then insert into private.suspended_keys (key, user_id) values (new.key, new.user_id) on conflict (key) do update set user_id = excluded.user_id, until = null;
  elsif exists (select 1 from private.suspended_keys where key = new.key) then insert into private.suspensions (user_id) values (new.user_id) on conflict do nothing; end if;
  return null;
end $$;
create trigger break_contact_key after insert on private.contact_keys for each row execute function private.on_contact_key();
insert into private.suspended_keys (key, user_id) select k.key, k.user_id from private.contact_keys k join private.suspensions s using (user_id) on conflict do nothing;

-- ---------- 3. Un fichier retiré compte jusqu'à son effacement réel ----------
-- end_upload est appelable par tous : elle ne fait plus que demander l'effacement. Seul le ménage du serveur libère la place (files_removed).
alter table public.uploads add column dropped_at timestamptz;
create or replace function public.end_upload(p_path text) returns void
language sql security definer set search_path = '' as $$
  update public.uploads set dropped_at = now() where path = p_path and user_id = private.uid() and ended_at is null and dropped_at is null;
$$;
create or replace function public.upload_size(p_user uuid, p_path text) returns bigint
language sql stable security definer set search_path = '' as $$ select size from public.uploads where path = p_path and user_id = p_user and ended_at is null and dropped_at is null; $$;
create or replace function public.start_upload(p_path text, p_size bigint, p_type text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); gb constant bigint := 1073741824;
begin
  if not private.upload_allowed(p_path) then raise exception 'Fichier refusé' using errcode = '42501'; end if;
  if p_size is null or p_size < 1 or p_size > 5 * gb then raise exception 'La limite est de 5 Go par fichier' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtext('break_uploads'));
  if exists (select 1 from public.uploads where path = p_path and (dropped_at is not null or ended_at is not null)) then raise exception 'Cet envoi a été annulé' using errcode = '22023'; end if;
  -- Trop près du ménage, une adresse d'envoi neuve lui survivrait.
  if exists (select 1 from public.uploads where path = p_path and created_at < now() - case when split_part(p_path, '/', 1) = split_part(p_path, '/', 2) then interval '23 hours' else interval '46 hours' end) then raise exception 'Cet envoi a expiré' using errcode = '22023'; end if;
  if exists (select 1 from public.uploads where path = p_path and user_id = me and size = p_size) then return; end if;  -- reprise
  if (select coalesce(sum(size), 0) from public.uploads where user_id = me and created_at > now() - interval '1 day') + p_size > 20 * gb then
    raise exception 'Vous avez atteint la limite de 20 Go par jour' using errcode = '22023'; end if;
  if (select coalesce(sum(size), 0) from public.uploads where ended_at is null) + p_size > 100 * gb then
    raise exception 'Le stockage de Break est plein' using errcode = '22023'; end if;
  insert into public.uploads (path, user_id, size, type) values (p_path, me, p_size, p_type);
end $$;
-- Les adresses d'envoi valent une heure : on attend qu'elles soient mortes, sinon le fichier pourrait revenir après l'effacement.
create or replace function public.expired_files() returns setof text
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.statuses where expires_at < now(); delete from public.pause_answers where created_at < now() - interval '7 days';
  return query select u.path from public.uploads u where u.ended_at is null
    and (u.dropped_at < now() - interval '65 minutes' or (
      u.created_at < now() - case when split_part(u.path, '/', 1) = split_part(u.path, '/', 2) then interval '25 hours' else interval '2 days' end
      and not exists (select 1 from public.messages x where x.file_path = u.path)
      and not exists (select 1 from public.posts x where x.file_path = u.path)
      and not exists (select 1 from public.statuses x where x.file_path = u.path)
      and not exists (select 1 from public.pause_answers x where x.file_path = u.path)))
    order by u.created_at limit 200;
end $$;

revoke execute on function private.on_agree(), private.refuse_suspended(), private.on_suspend(), private.on_contact_key() from public, anon, authenticated;
