-- Break : tout supprimer de son côté. Discussions et messages pour moi seulement (l'autre garde son historique), appels, commandes terminées, boutique, compte.

-- 1. Discussions et messages, pour moi seulement.
alter table public.members add column cleared_at timestamptz;  -- avant cette date, je ne vois plus rien de la discussion
create table public.message_hides (
  user_id uuid not null references public.profiles (id) on delete cascade, message_id uuid not null references public.messages (id) on delete cascade,
  primary key (user_id, message_id)
);
create index on public.message_hides (message_id);
alter table public.message_hides enable row level security; revoke all on public.message_hides from anon, authenticated;
create function private.msg_for_me(c uuid, at timestamptz, m uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members x where x.conversation_id = c and x.user_id = auth.uid() and (x.cleared_at is null or at > x.cleared_at))
    and not exists (select 1 from public.message_hides h where h.user_id = auth.uid() and h.message_id = m);
$$;
revoke execute on function private.msg_for_me(uuid, timestamptz, uuid) from public, anon; grant execute on function private.msg_for_me(uuid, timestamptz, uuid) to authenticated;
drop policy "lire mes messages" on public.messages;
create policy "lire mes messages" on public.messages for select to authenticated using (private.msg_for_me(conversation_id, created_at, id));

create function public.clear_conversation(p_conversation uuid) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid();
begin
  update public.members set cleared_at = now(), last_read_at = now() where conversation_id = p_conversation and user_id = me;
  if not found then raise exception 'Discussion introuvable' using errcode = 'P0002'; end if;
  delete from public.message_hides h using public.messages m where h.user_id = me and m.id = h.message_id and m.conversation_id = p_conversation;
end $$;
create function public.hide_message(p_message uuid) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid();
begin
  if not exists (select 1 from public.messages m where m.id = p_message and private.msg_for_me(m.conversation_id, m.created_at, m.id)) then raise exception 'Message introuvable' using errcode = 'P0002'; end if;
  insert into public.message_hides (user_id, message_id) values (me, p_message) on conflict do nothing;
end $$;
-- Une discussion effacée disparaît de la liste jusqu'au prochain message.
create or replace function public.my_conversations()
returns table (id uuid, kind text, name text, avatar_url text, muted boolean, last_message_at timestamptz,
               last_body text, last_file_type text, last_file_name text, last_file_wave text, last_sender uuid, last_deleted boolean, unread bigint, last_id uuid, last_enc text, last_ek uuid, ek uuid)
language sql stable security invoker set search_path = '' as $$
  select c.id, c.kind, c.name, c.avatar_url, m.muted, c.last_message_at, l.body, l.file_type, l.file_name, l.file_wave, l.sender_id, l.deleted_at is not null,
    (select count(*) from public.messages x where x.conversation_id = c.id and x.created_at > m.last_read_at and x.sender_id is distinct from m.user_id and x.deleted_at is null), l.id, l.enc, l.ek, private.conv_ek(c.id)
  from public.members m join public.conversations c on c.id = m.conversation_id
  left join lateral (select * from public.messages x where x.conversation_id = c.id order by x.created_at desc limit 1) l on true
  where m.user_id = (select auth.uid()) and (m.cleared_at is null or c.last_message_at > m.cleared_at) order by c.last_message_at desc;
$$;

-- 2. Appels : retirer de mon historique ; effacer une discussion efface aussi ses appels.
create table public.call_hides (
  user_id uuid not null references public.profiles (id) on delete cascade, call_id uuid not null references public.calls (id) on delete cascade,
  primary key (user_id, call_id)
);
create index on public.call_hides (call_id);
alter table public.call_hides enable row level security; revoke all on public.call_hides from anon, authenticated; grant select on public.call_hides to authenticated;
create policy "mes appels retires" on public.call_hides for select to authenticated using (user_id = (select auth.uid()));
create function public.hide_calls(p_calls uuid[]) returns void language sql security definer set search_path = '' as $$
  insert into public.call_hides (user_id, call_id) select private.uid(), c.id from public.calls c where c.id = any (p_calls[1:200]) and private.is_member(c.conversation_id) on conflict do nothing;
$$;
create or replace function public.my_calls()
returns table (id uuid, conversation_id uuid, video boolean, started_by uuid, created_at timestamptz, answered_at timestamptz, ended_at timestamptz, age int, joined boolean, declined boolean, live bigint)
language sql stable security invoker set search_path = '' as $$
  select c.id, c.conversation_id, c.video, c.started_by, c.created_at, c.answered_at, c.ended_at, extract(epoch from now() - c.created_at)::int,
    coalesce(p.joined_at is not null, false), coalesce(p.declined_at is not null, false),
    (select count(*) from public.call_people x where x.call_id = c.id and x.joined_at is not null and x.left_at is null and x.seen_at > now() - interval '75 seconds')
  from public.members m join public.calls c on c.conversation_id = m.conversation_id and c.created_at >= m.joined_at and (m.cleared_at is null or c.created_at > m.cleared_at)
  left join public.call_people p on p.call_id = c.id and p.user_id = m.user_id
  where m.user_id = (select auth.uid()) and not exists (select 1 from public.call_hides h where h.call_id = c.id and h.user_id = m.user_id) order by c.created_at desc limit 60;
$$;

-- 3. Commandes terminées retirées de ma liste ; une boutique ne ferme pas avec des commandes en cours.
alter table public.orders add column buyer_hidden boolean not null default false, add column seller_hidden boolean not null default false;
drop policy "mes commandes" on public.orders;
create policy "mes commandes" on public.orders for select to authenticated
  using ((buyer_id = (select auth.uid()) and not buyer_hidden) or (not seller_hidden and private.owns_shop(shop_id)));
create function public.hide_order(p_order uuid) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid();
begin
  update public.orders o set buyer_hidden = buyer_hidden or o.buyer_id = me,
    seller_hidden = seller_hidden or exists (select 1 from public.shops s where s.id = o.shop_id and s.owner_id = me)
  where o.id = p_order and o.status in ('delivered', 'refused', 'cancelled') and (o.buyer_id = me or exists (select 1 from public.shops s where s.id = o.shop_id and s.owner_id = me));
  if not found then raise exception 'Seule une commande terminée peut être retirée' using errcode = '22023'; end if;
end $$;
create function private.on_shop_close() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.orders where shop_id = old.id and status in ('pending', 'accepted')) then raise exception 'Des commandes sont en cours : acceptez-les, livrez-les ou refusez-les d’abord' using errcode = '22023'; end if;
  return old;
end $$;
create trigger break_shop_close before delete on public.shops for each row execute function private.on_shop_close();

-- 4. Supprimer mon compte : tout ce qui m'appartient part avec lui (les tables suivent le compte par « on delete cascade » ou « set null »).
-- Les fichiers de Supabase Storage sont retirés par l'application juste avant ; ceux de R2 par le ménage horaire.
create function public.delete_account(p_confirm text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid();
begin
  if p_confirm is distinct from 'SUPPRIMER' then raise exception 'Écrivez SUPPRIMER pour confirmer' using errcode = '22023'; end if;
  update public.orders o set status = 'cancelled', updated_at = now() from public.shops s where s.id = o.shop_id and s.owner_id = me and o.status in ('pending', 'accepted');
  delete from auth.users where id = me;
end $$;

revoke execute on function private.on_shop_close() from public, anon, authenticated;
revoke execute on function public.clear_conversation(uuid), public.hide_message(uuid), public.hide_calls(uuid[]), public.hide_order(uuid), public.delete_account(text) from public, anon;
grant execute on function public.clear_conversation(uuid), public.hide_message(uuid), public.hide_calls(uuid[]), public.hide_order(uuid), public.delete_account(text) to authenticated;
