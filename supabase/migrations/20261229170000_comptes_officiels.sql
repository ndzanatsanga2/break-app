-- Break : les comptes officiels. Un canal vérifié par la modération, qui publie aussi des articles et peut renvoyer vers la boutique de son propriétaire.
alter table public.channels add column official text not null default 'none' check (official in ('none', 'pending', 'yes')),
  add column official_at timestamptz, add column shop_id uuid references public.shops (id) on delete set null;
create index on public.channels (official) where official <> 'none';
grant update (shop_id) on public.channels to authenticated;  -- le statut officiel ne change que par les fonctions ci-dessous

-- Seulement sa propre boutique ; un compte officiel renommé repasse en examen, pour qu'on ne puisse pas changer d'identité après la vérification.
create function private.on_channel_official() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.shop_id is distinct from old.shop_id and new.shop_id is not null and not exists (select 1 from public.shops where id = new.shop_id and owner_id = new.owner_id)
  then raise exception 'Seule votre propre boutique peut être liée' using errcode = '22023'; end if;
  if new.official = 'yes' and new.name is distinct from old.name then new.official := 'pending'; new.official_at := now(); end if;
  return new;
end $$;
create trigger break_official before update on public.channels for each row execute function private.on_channel_official();

-- Articles : une publication avec un titre, une couverture facultative (avatars/<canal>/<photo>.jpg) et un texte plus long.
alter table public.posts add column title text check (char_length(btrim(title)) between 2 and 120),
  add column cover_url text check (cover_url ~ ('^https://ocqsblbvbaaxxorghhtp\.supabase\.co/storage/v1/object/public/avatars/' || channel_id || '/[0-9a-f-]{36}\.jpg$')),
  drop constraint posts_body_check, add constraint posts_body_check check (char_length(body) between 1 and case when title is null then 8000 else 20000 end),
  add constraint posts_article_check check ((title is null and cover_url is null) or (title is not null and body is not null and file_path is null));
grant insert (title, cover_url) on public.posts to authenticated;

create function public.ask_official(p_channel uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.channels set official = 'pending', official_at = now() where id = p_channel and owner_id = private.uid() and official = 'none' and private.active(owner_id);
  if not found then raise exception 'Demande impossible pour ce canal' using errcode = '22023'; end if;
end $$;
create function public.mod_officials() returns table (id uuid, name text, description text, avatar_url text, owner text, owner_handle text, followers bigint, asked_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.moderator();
  return query select c.id, c.name, c.description, c.avatar_url, p.name, p.handle, (select count(*) from public.channel_follows f where f.channel_id = c.id), c.official_at
    from public.channels c join public.profiles p on p.id = c.owner_id where c.official = 'pending' order by c.official_at limit 100;
end $$;
create function public.mod_official(p_channel uuid, p_ok boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.moderator();
  update public.channels set official = case when p_ok then 'yes' else 'none' end, official_at = now() where id = p_channel and official = 'pending';
  if not found then raise exception 'Demande introuvable' using errcode = 'P0002'; end if;
end $$;
-- Les comptes officiels, les plus suivis d'abord.
create function public.official_list() returns table (id uuid, name text, description text, avatar_url text, shop_id uuid, followers bigint, following boolean, mine boolean)
language sql stable security definer set search_path = '' as $$
  select c.id, c.name, c.description, c.avatar_url, c.shop_id, (select count(*) from public.channel_follows f where f.channel_id = c.id) as n,
    exists (select 1 from public.channel_follows f where f.channel_id = c.id and f.user_id = private.uid()), c.owner_id = private.uid()
  from public.channels c where c.official = 'yes' order by n desc, c.last_post_at desc limit 100;
$$;
-- Le fil des comptes officiels qu'on suit.
create function public.official_feed(p_before timestamptz default null) returns table (id uuid, channel_id uuid, channel_name text, channel_avatar text, title text, cover_url text, body text, file_type text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.id, c.id, c.name, c.avatar_url, p.title, p.cover_url, p.body, p.file_type, p.created_at
  from public.posts p join public.channels c on c.id = p.channel_id and c.official = 'yes' join public.channel_follows f on f.channel_id = c.id and f.user_id = private.uid()
  where p_before is null or p.created_at < p_before order by p.created_at desc limit 30;
$$;

drop function public.channel_list(text, uuid);
create function public.channel_list(p_query text default '', p_id uuid default null)
returns table (id uuid, name text, description text, avatar_url text, mine boolean, following boolean, followers bigint, unread bigint, last_post_at timestamptz, last_body text, last_file_type text, last_file_name text, official text, shop_id uuid)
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
    k.last_post_at, coalesce(l.title, l.body), l.file_type, l.file_name, case when k.official = 'yes' or k.mine then k.official else 'none' end, k.shop_id
  from kept k left join lateral (select * from public.posts p where p.channel_id = k.id order by p.created_at desc limit 1) l on true
  order by k.mine desc, k.following desc, case when k.mine or k.following then k.last_post_at end desc, k.followers desc;
$$;
drop function public.channel_posts(uuid, timestamptz);
create function public.channel_posts(p_channel uuid, p_before timestamptz default null)
returns table (id uuid, body text, file_path text, file_name text, file_type text, file_size bigint, file_w int, file_h int, created_at timestamptz, likes bigint, liked boolean, title text, cover_url text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.body, p.file_path, p.file_name, p.file_type, p.file_size, p.file_w, p.file_h, p.created_at,
    (select count(*) from public.post_likes x where x.post_id = p.id), exists (select 1 from public.post_likes x where x.post_id = p.id and x.user_id = private.uid()), p.title, p.cover_url
  from public.posts p where private.uid() is not null and p.channel_id = p_channel and (p_before is null or p.created_at < p_before) order by p.created_at desc limit 20;
$$;

revoke execute on function private.on_channel_official() from public, anon, authenticated;
revoke execute on function public.ask_official(uuid), public.mod_officials(), public.mod_official(uuid, boolean), public.official_list(), public.official_feed(timestamptz),
  public.channel_list(text, uuid), public.channel_posts(uuid, timestamptz) from public, anon;
grant execute on function public.ask_official(uuid), public.mod_officials(), public.mod_official(uuid, boolean), public.official_list(), public.official_feed(timestamptz),
  public.channel_list(text, uuid), public.channel_posts(uuid, timestamptz) to authenticated;
