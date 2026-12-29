-- Groupes : message épinglé, sondages, rôles d'administrateur, lien d'invitation.
-- Les textes restent chiffrés : un sondage est un message chiffré ; la base ne garde que le numéro du choix de chacun.

alter table public.conversations add column pinned_id uuid, add column pinned_at timestamptz,
  add column invite_code text unique check (invite_code ~ '^[0-9a-f]{32}$');
alter table public.conversations add constraint conversations_pinned_fk foreign key (pinned_id, id)
  references public.messages (id, conversation_id) on delete set null (pinned_id);

-- Épingler (ou retirer l'épingle) : tout membre d'une discussion à deux, un administrateur dans un groupe.
create function public.pin_message(p_conversation uuid, p_message uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare k text;
begin
  perform private.uid();
  select kind into k from public.conversations where id = p_conversation for update;
  if not found or not private.is_member(p_conversation) then raise exception 'Discussion introuvable' using errcode = 'P0002'; end if;
  if not private.active(auth.uid()) then raise exception 'Compte suspendu' using errcode = '42501'; end if;
  if k = 'group' and not private.is_admin(p_conversation) then raise exception 'Réservé aux administrateurs' using errcode = '42501'; end if;
  if p_message is not null and not exists (select 1 from public.messages where id = p_message and conversation_id = p_conversation and deleted_at is null) then
    raise exception 'Message introuvable' using errcode = 'P0002'; end if;
  update public.conversations set pinned_id = p_message, pinned_at = case when p_message is null then null else now() end where id = p_conversation;
end $$;

-- Nommer ou retirer un administrateur ; il en reste toujours un.
create function public.set_role(p_conversation uuid, p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.uid();
  if p_role not in ('admin', 'member') then raise exception 'Rôle inconnu' using errcode = '22023'; end if;
  perform 1 from public.conversations where id = p_conversation and kind = 'group' for update;
  if not found or not private.is_admin(p_conversation) then raise exception 'Réservé aux administrateurs' using errcode = '42501'; end if;
  update public.members set role = p_role where conversation_id = p_conversation and user_id = p_user;
  if not found then raise exception 'Cette personne n’est pas dans le groupe' using errcode = 'P0002'; end if;
  if not exists (select 1 from public.members where conversation_id = p_conversation and role = 'admin') then
    raise exception 'Il faut au moins un administrateur' using errcode = '22023'; end if;
end $$;

-- Lien d'invitation : créé, changé ou supprimé par un administrateur.
create function public.group_invite(p_conversation uuid, p_mode text) returns text
language plpgsql security definer set search_path = '' as $$
declare c text;
begin
  perform private.uid();
  if not exists (select 1 from public.conversations where id = p_conversation and kind = 'group') or not private.is_admin(p_conversation) then
    raise exception 'Réservé aux administrateurs' using errcode = '42501'; end if;
  if p_mode = 'off' then update public.conversations set invite_code = null where id = p_conversation; return null; end if;
  if p_mode not in ('get', 'new') then raise exception 'Demande inconnue' using errcode = '22023'; end if;
  update public.conversations set invite_code = replace(gen_random_uuid()::text, '-', '')
    where id = p_conversation and (invite_code is null or p_mode = 'new') returning invite_code into c;
  return coalesce(c, (select invite_code from public.conversations where id = p_conversation));
end $$;

create function public.invite_preview(p_code text)
returns table (id uuid, name text, avatar_url text, members bigint, joined boolean)
language sql stable security definer set search_path = '' as $$
  select c.id, c.name, c.avatar_url, (select count(*) from public.members m where m.conversation_id = c.id), private.is_member(c.id)
  from public.conversations c where private.uid() is not null and c.kind = 'group' and c.invite_code = p_code;
$$;

create function public.join_group(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); c uuid;
begin
  if not private.active(me) then raise exception 'Compte suspendu' using errcode = '42501'; end if;
  select id into c from public.conversations where kind = 'group' and invite_code = p_code for update;
  if not found then raise exception 'Ce lien d’invitation n’est plus valable' using errcode = 'P0002'; end if;
  if exists (select 1 from public.members m where m.conversation_id = c and m.role = 'admin' and private.blocked(m.user_id, me)) then
    raise exception 'Ce lien d’invitation n’est plus valable' using errcode = 'P0002'; end if;
  if not exists (select 1 from public.members where conversation_id = c and user_id = me) then
    if (select count(*) from public.members where conversation_id = c) >= 256 then raise exception 'Le groupe est complet' using errcode = '22023'; end if;
    insert into public.members (conversation_id, user_id) values (c, me);
  end if;
  return c;
end $$;

-- Votes des sondages.
create table public.poll_votes (
  message_id uuid not null,
  conversation_id uuid not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  choice smallint not null check (choice between 0 and 11),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id),
  foreign key (message_id, conversation_id) references public.messages (id, conversation_id) on delete cascade
);
create index poll_votes_conv on public.poll_votes (conversation_id);
alter table public.poll_votes enable row level security;
revoke all on public.poll_votes from anon, authenticated;
grant select, delete on public.poll_votes to authenticated;
grant insert (message_id, conversation_id, user_id, choice), update (choice) on public.poll_votes to authenticated;
create policy "voir les votes de mes discussions" on public.poll_votes for select to authenticated using (private.is_member(conversation_id));
create policy "voter" on public.poll_votes for insert to authenticated
  with check (user_id = (select auth.uid()) and private.is_member(conversation_id) and private.active(user_id));
create policy "changer mon vote" on public.poll_votes for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and private.is_member(conversation_id));
create policy "retirer mon vote" on public.poll_votes for delete to authenticated using (user_id = (select auth.uid()));

revoke execute on function public.pin_message(uuid, uuid), public.set_role(uuid, uuid, text), public.group_invite(uuid, text), public.invite_preview(text), public.join_group(text) from public, anon;
grant execute on function public.pin_message(uuid, uuid), public.set_role(uuid, uuid, text), public.group_invite(uuid, text), public.invite_preview(text), public.join_group(text) to authenticated;
