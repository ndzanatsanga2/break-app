-- Suite de l'audit : lien d'invitation après une exclusion, photo de profil, groupe sans administrateur.

-- ---------- 5. Lien d'invitation ----------
-- Seuls les administrateurs l'obtiennent, par group_invite. La table ne le montre plus ; toute future colonne devra être ouverte explicitement.
do $$ begin
  revoke select on public.conversations from authenticated;
  execute (select 'grant select (' || string_agg(quote_ident(attname), ', ' order by attnum) || ') on public.conversations to authenticated'
    from pg_attribute where attrelid = 'public.conversations'::regclass and attnum > 0 and not attisdropped and attname <> 'invite_code');
end $$;
-- Exclure quelqu'un change le lien : l'ancien ne marche plus.
create or replace function public.remove_member(p_conversation uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid();
begin
  perform 1 from public.conversations where id = p_conversation and kind = 'group' for update;
  if not found or not private.is_member(p_conversation) then raise exception 'Groupe introuvable' using errcode = 'P0002'; end if;
  if p_user <> me and not private.is_admin(p_conversation) then raise exception 'Réservé aux administrateurs' using errcode = '42501'; end if;
  delete from public.members where conversation_id = p_conversation and user_id = p_user;  -- la suite : on_member_left
  if found and p_user <> me then
    update public.conversations set invite_code = replace(gen_random_uuid()::text, '-', '') where id = p_conversation and invite_code is not null; end if;
end $$;

-- ---------- 7. Un groupe garde toujours un administrateur ----------
-- Vaut pour un départ comme pour un compte supprimé : le plus ancien membre prend la suite, un groupe vide disparaît.
create function private.on_member_left() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.conversations where id = old.conversation_id and kind = 'group' for update;
  if not found then return null; end if;
  if not exists (select 1 from public.members where conversation_id = old.conversation_id) then delete from public.conversations where id = old.conversation_id;
  elsif not exists (select 1 from public.members where conversation_id = old.conversation_id and role = 'admin') then
    update public.members set role = 'admin' where conversation_id = old.conversation_id
      and user_id = (select user_id from public.members where conversation_id = old.conversation_id order by private.active(user_id) desc, joined_at, user_id limit 1);
  end if;
  return null;
end $$;
create trigger break_member_left after delete on public.members for each row execute function private.on_member_left();
revoke execute on function private.on_member_left() from public, anon, authenticated;
update public.members m set role = 'admin' from public.conversations c where c.id = m.conversation_id and c.kind = 'group'
  and not exists (select 1 from public.members x where x.conversation_id = c.id and x.role = 'admin')
  and m.user_id = (select x.user_id from public.members x where x.conversation_id = c.id order by x.joined_at, x.user_id limit 1);

-- ---------- 6. Photo de profil ----------
-- Chacun peut écrire ce qu'il veut dans raw_user_meta_data : on n'en accepte qu'une adresse des photos de compte Google.
create function private.google_photo(a text) returns boolean language sql immutable set search_path = '' as $$
  select coalesce(char_length(a) <= 500 and a ~ '^https://lh[0-9]\.googleusercontent\.com/[A-Za-z0-9_./=-]+$', false);
$$;
revoke execute on function private.google_photo(text) from public, anon, authenticated;
create or replace function private.on_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
declare a text := new.raw_user_meta_data ->> 'avatar_url';
begin
  insert into public.profiles (id, handle, name, avatar_url) values (
    new.id, 'u' || substr(replace(new.id::text, '-', ''), 1, 16),
    coalesce(nullif(btrim(left(btrim(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', '')), 40)), ''), 'Nouveau membre'),
    case when private.google_photo(a) then a end);
  return new;
end $$;
create or replace function private.on_profile() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- Seulement sa propre photo déposée ici, ou celle de son compte Google : une autre adresse permettrait de pister ceux qui l'affichent.
  if new.avatar_url is distinct from old.avatar_url and new.avatar_url is not null
    and new.avatar_url !~ ('^https://ocqsblbvbaaxxorghhtp\.supabase\.co/storage/v1/object/public/avatars/' || new.id || '/[0-9a-f-]{36}\.jpg$')
    and not (private.google_photo(new.avatar_url) and exists (select 1 from auth.users u where u.id = new.id and u.raw_user_meta_data ->> 'avatar_url' = new.avatar_url))
  then raise exception 'Photo refusée' using errcode = '22023'; end if;
  return new;
end $$;
