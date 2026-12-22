-- Break : photo des groupes (administrateurs) et des canaux (créateur).
alter table public.channels add column avatar_url text;
grant update (avatar_url) on public.channels to authenticated;
grant update (avatar_url) on public.conversations to authenticated;

-- avatars/<moi | groupe | canal>/<photo>.jpg
create function private.avatar_allowed(n text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare a uuid;
begin
  if n !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f-]{36}\.jpg$' then return false; end if;
  a := split_part(n, '/', 1)::uuid;
  return a = auth.uid() or private.is_admin(a) or private.owns_channel(a);
end $$;
revoke execute on function private.avatar_allowed(text) from public, anon;
grant execute on function private.avatar_allowed(text) to authenticated;
drop policy "break voir mes photos de profil" on storage.objects;
drop policy "break deposer ma photo de profil" on storage.objects;
drop policy "break retirer ma photo de profil" on storage.objects;
create policy "break voir mes photos" on storage.objects for select to authenticated using (bucket_id = 'avatars' and private.avatar_allowed(name));
create policy "break deposer une photo" on storage.objects for insert to authenticated with check (bucket_id = 'avatars' and private.avatar_allowed(name));
create policy "break retirer une photo" on storage.objects for delete to authenticated using (bucket_id = 'avatars' and private.avatar_allowed(name));

-- Seulement une photo déposée dans le dossier du groupe ou du canal.
create function private.on_photo() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.avatar_url is distinct from old.avatar_url and new.avatar_url !~ ('^https://ocqsblbvbaaxxorghhtp\.supabase\.co/storage/v1/object/public/avatars/' || new.id || '/[0-9a-f-]{36}\.jpg$')
  then raise exception 'Photo refusée' using errcode = '22023'; end if;
  return new;
end $$;
create trigger break_photo before update of avatar_url on public.conversations for each row execute function private.on_photo();
create trigger break_photo before update of avatar_url on public.channels for each row execute function private.on_photo();
create function private.on_group_changed() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (new.name, new.avatar_url) is distinct from (old.name, old.avatar_url) then perform private.notify_members(new.id, 'members', jsonb_build_object('conversation_id', new.id)); end if;
  return null;
end $$;
create trigger break_group_changed after update of name, avatar_url on public.conversations for each row execute function private.on_group_changed();
revoke execute on function private.on_photo(), private.on_group_changed() from public, anon, authenticated;

drop function public.channel_list(text, uuid);
create function public.channel_list(p_query text default '', p_id uuid default null)
returns table (id uuid, name text, description text, avatar_url text, mine boolean, following boolean, followers bigint, unread bigint, last_post_at timestamptz, last_body text, last_file_type text, last_file_name text)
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
  select k.id, k.name, k.description, k.avatar_url, k.mine, k.following, k.followers,
    case when k.following then (select count(*) from public.posts p where p.channel_id = k.id and p.created_at > k.last_read_at) else 0 end,
    k.last_post_at, l.body, l.file_type, l.file_name
  from kept k left join lateral (select * from public.posts p where p.channel_id = k.id order by p.created_at desc limit 1) l on true
  order by k.mine desc, k.following desc, case when k.mine or k.following then k.last_post_at end desc, k.followers desc;
$$;
revoke execute on function public.channel_list(text, uuid) from public, anon;
grant execute on function public.channel_list(text, uuid) to authenticated;
