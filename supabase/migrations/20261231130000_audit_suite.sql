-- Fin de l'audit : plafond de Supabase Storage, avis de la boutique, comptes officiels, messages programmés refusés, montée en charge.

-- ---------- 1. Moments et photos : plafond et ménage ----------
-- Le forfait gratuit de Supabase s'arrête à 1 Go. À relever ici si le forfait change.
create function private.storage_state() returns text language sql stable security definer set search_path = '' as $$
  select case when coalesce(sum((o.metadata ->> 'size')::bigint), 0) > 900 * 1048576 then 'plein'
    when coalesce(sum((o.metadata ->> 'size')::bigint) filter (where o.owner_id = (select auth.uid())::text and o.created_at > now() - interval '1 day'), 0) > 200 * 1048576
      or count(*) filter (where o.owner_id = (select auth.uid())::text and o.created_at > now() - interval '1 day') >= 300 then 'jour' else 'ok' end
  from storage.objects o;
$$;
revoke execute on function private.storage_state() from public, anon; grant execute on function private.storage_state() to authenticated;
create policy "break plafond de stockage" on storage.objects as restrictive for insert to authenticated with check (private.storage_state() = 'ok');
-- L'application demande avant d'envoyer, pour dire clairement ce qui bloque.
create function public.storage_check() returns void language plpgsql stable security definer set search_path = '' as $$
declare s text;
begin
  perform private.uid(); s := private.storage_state();
  if s = 'jour' then raise exception 'Vous avez beaucoup publié aujourd’hui, réessayez demain' using errcode = '22023'; end if;
  if s = 'plein' then raise exception 'Le stockage de Break est plein' using errcode = '22023'; end if;
end $$;
-- Fichiers d'un moment jamais publié, ou supprimé autrement que par son auteur : effacés par le ménage horaire.
create function public.stale_moments() returns setof text language sql stable security definer set search_path = '' as $$
  select o.name from storage.objects o where o.bucket_id = 'moments' and o.created_at < now() - interval '25 hours'
    and not exists (select 1 from public.moments m
      where m.id = case when split_part(o.name, '/', 2) ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then split_part(o.name, '/', 2)::uuid end
        and (o.name = any (m.photos) or o.name in (m.video, m.poster, m.audio)))
  order by o.created_at limit 200;
$$;

-- ---------- 2. Boutique ----------
-- Le client peut confirmer lui-même la réception ; le commerçant ne décide plus seul si un avis est possible.
create or replace function public.set_order_status(p_order uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); o public.orders; seller boolean;
begin
  select * into o from public.orders where id = p_order for update;
  if o.id is null then raise exception 'Commande introuvable' using errcode = '22023'; end if;
  seller := exists (select 1 from public.shops where id = o.shop_id and owner_id = me);
  if not coalesce((seller and ((o.status = 'pending' and p_status in ('accepted', 'refused')) or (o.status = 'accepted' and p_status in ('delivered', 'refused'))))
    or (o.buyer_id = me and ((o.status = 'pending' and p_status = 'cancelled') or (o.status = 'accepted' and p_status = 'delivered'))), false) then raise exception 'Changement refusé' using errcode = '22023'; end if;
  update public.orders set status = p_status, updated_at = now() where id = o.id;
end $$;
-- Avis : commande livrée, refusée après avoir été acceptée, ou acceptée depuis une semaine sans suite.
create or replace function public.review_order(p_order uuid, p_stars integer, p_body text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); o public.orders;
begin
  if not private.active(me) then raise exception 'Compte suspendu' using errcode = '42501'; end if;
  select * into o from public.orders where id = p_order and buyer_id = me;
  if o.id is null or not coalesce(o.status = 'delivered' or (o.status = 'refused' and o.accepted_at is not null) or (o.status = 'accepted' and o.accepted_at < now() - interval '7 days'), false)
  then raise exception 'Vous pourrez donner un avis une fois la commande livrée, ou une semaine après son acceptation' using errcode = '22023'; end if;
  insert into public.reviews (order_id, shop_id, product_id, buyer_id, stars, body) values (o.id, o.shop_id, o.product_id, me, p_stars, nullif(btrim(p_body), ''))
  on conflict (order_id) do update set stars = excluded.stars, body = excluded.body, created_at = now();
end $$;
-- Pas de notification au client pour ce qu'il vient de confirmer lui-même (seule cette condition change).
create or replace function private.on_order_step() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.shipped_at is distinct from old.shipped_at or new.seller_note is distinct from old.seller_note then
    perform realtime.send(jsonb_build_object('order_id', new.id), 'order', 'user:' || new.buyer_id, true);
  end if;
  if ((new.status is distinct from old.status and new.status in ('accepted', 'delivered', 'refused')) or new.shipped_at is distinct from old.shipped_at or new.seller_note is distinct from old.seller_note)
    and (select auth.uid()) is distinct from new.buyer_id
    and to_regnamespace('net') is not null and exists (select 1 from public.push_subs where user_id = new.buyer_id) then
    begin
      execute 'select net.http_post(url := $1, body := $2, headers := $3)' using 'https://ocqsblbvbaaxxorghhtp.supabase.co/functions/v1/notifier',
        jsonb_build_object('kind', 'order', 'id', new.id), jsonb_build_object('Content-Type', 'application/json', 'x-hook', (select hook from private.push_config));
    exception when others then raise warning 'notification: %', sqlerrm;
    end;
  end if;
  return null;
end $$;
-- Fermer garde les commandes et les avis : rouvrir ne remet pas la réputation à zéro. Sans commande, tout est effacé.
alter table public.shops drop constraint shops_status_check, add constraint shops_status_check check (status in ('pending', 'yes', 'refused', 'closed'));
revoke delete on public.shops from authenticated; drop policy "fermer ma boutique" on public.shops;
create function public.close_shop() returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); s uuid;
begin
  select id into s from public.shops where owner_id = me for update;
  if s is null then raise exception 'Boutique introuvable' using errcode = 'P0002'; end if;
  if exists (select 1 from public.orders where shop_id = s and status in ('pending', 'accepted')) then raise exception 'Des commandes sont en cours : acceptez-les, livrez-les ou refusez-les d’abord' using errcode = '22023'; end if;
  if not exists (select 1 from public.orders where shop_id = s) then delete from public.shops where id = s; return; end if;
  delete from public.products where shop_id = s; delete from private.shop_requests where shop_id = s;
  update public.channels set shop_id = null where shop_id = s;
  update public.shops set status = 'closed' where id = s;
end $$;

-- ---------- 3. Comptes officiels : changer de nom, de photo ou de description repasse en examen ----------
create or replace function private.on_channel_official() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.shop_id is distinct from old.shop_id and new.shop_id is not null and not exists (select 1 from public.shops where id = new.shop_id and owner_id = new.owner_id and status = 'yes')
  then raise exception 'Seule votre propre boutique peut être liée' using errcode = '22023'; end if;
  if new.official = 'yes' and (new.name, new.avatar_url, new.description) is distinct from (old.name, old.avatar_url, old.description) then new.official := 'pending'; new.official_at := now(); end if;
  return new;
end $$;
-- Le compteur de la modération comprend aussi les demandes de compte officiel.
create or replace function public.my_settings() returns table (findable boolean, moderator boolean, suspended boolean, open_reports bigint, pause boolean)
language sql stable security definer set search_path = '' as $$
  select coalesce((select s.findable from public.settings s where s.user_id = private.uid()), true), m.ok, not private.active(private.uid()),
    case when m.ok then (select count(*) from public.reports where closed_at is null) + (select count(*) from public.shops where status = 'pending') + (select count(*) from public.channels where official = 'pending') else 0 end,
    coalesce((select s.pause from public.settings s where s.user_id = private.uid()), true)
  from (select exists (select 1 from private.moderators where user_id = private.uid()) as ok) m;
$$;

-- ---------- 4. Un message programmé qui n'a pas pu partir reste, et son auteur est prévenu ----------
alter table public.scheduled_messages add column failed_at timestamptz;
drop index public.scheduled_due; create index scheduled_due on public.scheduled_messages (send_at) where failed_at is null;
create or replace function private.on_schedule() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.scheduled_messages where sender_id = new.sender_id and failed_at is null) >= 50 then
    raise exception 'Pas plus de 50 messages programmés' using errcode = '22023'; end if;
  return new;
end $$;
create or replace function private.tick_messages() returns void language plpgsql security definer set search_path = '' as $$
declare s public.scheduled_messages; sent boolean;
begin
  for s in select * from public.scheduled_messages where send_at <= now() and failed_at is null order by send_at limit 200 for update skip locked loop
    sent := false;
    begin
      if private.can_write_as(s.sender_id, s.conversation_id) then
        insert into public.messages (id, conversation_id, sender_id, body, enc, ek) values (s.id, s.conversation_id, s.sender_id, s.body, s.enc, s.ek); sent := true;
      end if;
    exception when others then sent := false;  -- discussion devenue chiffrée, clé retirée…
    end;
    if sent then delete from public.scheduled_messages where id = s.id; continue; end if;
    update public.scheduled_messages set failed_at = now() where id = s.id;
    perform realtime.send(jsonb_build_object('id', s.id), 'programme', 'user:' || s.sender_id, true);
    if to_regnamespace('net') is not null and exists (select 1 from public.push_subs where user_id = s.sender_id) then
      begin
        execute 'select net.http_post(url := $1, body := $2, headers := $3)' using 'https://ocqsblbvbaaxxorghhtp.supabase.co/functions/v1/notifier',
          jsonb_build_object('kind', 'order', 'id', s.id), jsonb_build_object('Content-Type', 'application/json', 'x-hook', (select hook from private.push_config));
      exception when others then raise warning 'notification: %', sqlerrm;
      end;
    end if;
  end loop;
  delete from public.scheduled_messages where failed_at < now() - interval '30 days';
  delete from public.messages where expires_at < now();
end $$;
-- « order » est, pour la fonction notifier, le genre des notifications simples, sans réponse directe : il sert aussi aux messages programmés refusés.
create or replace function public.order_targets(p_id uuid) returns table (endpoint text, p256dh text, auth text, title text, body text, tag text, url text, icon text)
language sql stable security definer set search_path = '' as $$
  select s.endpoint, s.p256dh, s.auth, 'Nouvelle commande', o.qty || ' × ' || left(o.title, 80) || ', ' || o.total || ' FCFA', 'o:' || o.id, '/?o=1', null::text
  from public.orders o join public.shops h on h.id = o.shop_id join public.push_subs s on s.user_id = h.owner_id where o.id = p_id and o.status = 'pending'
  union all
  select s.endpoint, s.p256dh, s.auth,
    case when o.status = 'delivered' then 'Commande livrée' when o.status = 'refused' then 'Commande refusée' when o.shipped_at is not null then 'Commande en route' else 'Commande acceptée' end,
    o.qty || ' × ' || left(o.title, 80) || coalesce(' · ' || o.seller_note, ''), 'o:' || o.id, '/?o=2', null::text
  from public.orders o join public.push_subs s on s.user_id = o.buyer_id where o.id = p_id and o.status in ('accepted', 'delivered', 'refused')
  union all
  select s.endpoint, s.p256dh, s.auth, 'Message programmé non envoyé', 'Ouvrez Break pour le revoir', 'p:' || x.id, '/', null::text
  from public.scheduled_messages x join public.push_subs s on s.user_id = x.sender_id where x.id = p_id and x.failed_at is not null;
$$;

-- ---------- 5. Montée en charge ----------
-- Une seule discussion à relire quand un message arrive (même contenu que my_conversations).
create function public.my_conversation(p_id uuid)
returns table (id uuid, kind text, name text, avatar_url text, muted boolean, last_message_at timestamptz,
               last_body text, last_file_type text, last_file_name text, last_file_wave text, last_sender uuid, last_deleted boolean, unread bigint, last_id uuid, last_enc text, last_ek uuid, ek uuid)
language sql stable security invoker set search_path = '' as $$
  select c.id, c.kind, c.name, c.avatar_url, m.muted, c.last_message_at, l.body, l.file_type, l.file_name, l.file_wave, l.sender_id, l.deleted_at is not null,
    (select count(*) from public.messages x where x.conversation_id = c.id and x.created_at > m.last_read_at and x.sender_id is distinct from m.user_id and x.deleted_at is null), l.id, l.enc, l.ek, private.conv_ek(c.id)
  from public.members m join public.conversations c on c.id = m.conversation_id
  left join lateral (select * from public.messages x where x.conversation_id = c.id order by x.created_at desc limit 1) l on true
  where m.user_id = (select auth.uid()) and m.conversation_id = p_id and (m.cleared_at is null or c.last_message_at > m.cleared_at);
$$;
-- Une simple lecture dit qui a lu et quand : personne n'a plus à tout recharger.
create or replace function private.on_member() returns trigger language plpgsql security definer set search_path = '' as $$
declare r public.members := coalesce(new, old);
begin
  perform private.notify_members(r.conversation_id, 'members', jsonb_build_object('conversation_id', r.conversation_id)
    || case when tg_op = 'UPDATE' and new.role = old.role then jsonb_build_object('read', r.user_id, 'at', r.last_read_at) else '{}'::jsonb end);
  if tg_op = 'DELETE' then perform realtime.send(jsonb_build_object('conversation_id', r.conversation_id), 'members', 'user:' || r.user_id, true); end if;
  return null;
end $$;
-- Index des clés étrangères.
create index on public.orders (product_id); create index on public.conversations (pinned_id, id) where pinned_id is not null;
create index on public.poll_votes (user_id); create index on public.poll_votes (message_id, conversation_id);
create index on public.channels (shop_id) where shop_id is not null;
create index on public.scheduled_messages (conversation_id); create index on public.scheduled_messages (sender_id); create index on public.scheduled_messages (ek) where ek is not null;
create index on public.reviews (product_id); create index on public.reviews (buyer_id);
-- L'historique des tâches automatiques grossit de milliers de lignes par jour : on garde une semaine.
do $$ begin if exists (select 1 from pg_extension where extname = 'pg_cron') then
  perform cron.schedule('break-historique', '41 3 * * *', $c$delete from cron.job_run_details where end_time < now() - interval '7 days'$c$); end if; end $$;

revoke execute on function public.storage_check(), public.close_shop(), public.my_conversation(uuid) from public, anon;
grant execute on function public.storage_check(), public.close_shop(), public.my_conversation(uuid) to authenticated;
revoke execute on function public.stale_moments() from public, anon, authenticated; grant execute on function public.stale_moments() to service_role;
