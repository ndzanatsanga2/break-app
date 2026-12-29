-- Profils publics et abonnements : tout membre peut en suivre un autre, sauf en cas de blocage.

create table public.follows (
  follower_id uuid not null references public.profiles (id) on delete cascade,
  followee_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index follows_followee on public.follows (followee_id);
alter table public.follows enable row level security;
revoke all on public.follows from anon, authenticated;
grant select, delete on public.follows to authenticated;
grant insert (follower_id, followee_id) on public.follows to authenticated;
create policy "voir les abonnements" on public.follows for select to authenticated
  using (private.sees(follower_id) and private.sees(followee_id));
create policy "suivre un membre" on public.follows for insert to authenticated
  with check (follower_id = (select auth.uid()) and private.active(follower_id) and private.sees(followee_id));
-- On arrête de suivre, ou on retire un abonné.
create policy "arrêter de suivre" on public.follows for delete to authenticated
  using ((select auth.uid()) in (follower_id, followee_id));

-- Un blocage met fin aux abonnements dans les deux sens.
create function private.on_block_follows() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.follows where (follower_id = new.blocker_id and followee_id = new.blocked_id) or (follower_id = new.blocked_id and followee_id = new.blocker_id);
  return new;
end $$;
create trigger break_block_follows after insert on public.blocks for each row execute function private.on_block_follows();

-- Le nom public des auteurs de contenus publics (moments, abonnés), sans ouvrir la table des profils.
create function public.public_names(p_ids uuid[])
returns table (id uuid, handle text, name text, avatar_url text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.handle, p.name, p.avatar_url from public.profiles p
  where private.uid() is not null and p.id = any (p_ids[1:200]) and private.sees(p.id);
$$;

create function public.public_profile(p_user uuid)
returns table (id uuid, handle text, name text, avatar_url text, about text, followers bigint, following bigint, i_follow boolean, follows_me boolean, moments bigint, shop_id uuid, shop_name text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.handle, p.name, p.avatar_url, p.about,
    (select count(*) from public.follows f where f.followee_id = p.id and private.sees(f.follower_id)),
    (select count(*) from public.follows f where f.follower_id = p.id and private.sees(f.followee_id)),
    exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.followee_id = p.id),
    exists (select 1 from public.follows f where f.follower_id = p.id and f.followee_id = auth.uid()),
    (select count(*) from public.moments m where m.user_id = p.id),
    s.id, s.name
  from public.profiles p
  left join lateral (select s.id, s.name from public.shops s where s.owner_id = p.id and (s.owner_id = auth.uid() or private.shop_visible(s.id))) s on true
  where private.uid() is not null and p.id = p_user and private.sees(p.id);
$$;

revoke execute on function public.public_names(uuid[]), public.public_profile(uuid), private.on_block_follows() from public, anon;
grant execute on function public.public_names(uuid[]), public.public_profile(uuid) to authenticated;
