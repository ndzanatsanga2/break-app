-- La Boutique est réservée aux vrais commerçants : on dépose une demande, la modération accepte ou refuse.
alter table public.shops add column status text not null default 'pending' check (status in ('pending', 'yes', 'refused'));
update public.shops set status = 'yes';  -- les boutiques déjà ouvertes le restent
create index on public.shops (created_at) where status = 'pending';
revoke insert, insert (owner_id, name, about) on public.shops from authenticated;
drop policy "ouvrir ma boutique" on public.shops;

-- Ce que le commerçant dit à la modération. Lu par elle seule, effacé dès la décision.
create table private.shop_requests (
  shop_id uuid primary key references public.shops (id) on delete cascade,
  goods text not null check (char_length(btrim(goods)) between 10 and 500),
  items integer not null check (items between 1 and 100000),
  city text not null check (char_length(btrim(city)) between 2 and 80),
  phone text not null check (phone ~ '^\+?[0-9]{8,15}$'),
  asked_at timestamptz not null default now()
);
alter table private.shop_requests enable row level security;

create function public.ask_shop(p_name text, p_about text, p_goods text, p_items integer, p_city text, p_phone text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); s uuid;
begin
  if not private.active(me) then raise exception 'Votre compte est suspendu' using errcode = '22023'; end if;
  if exists (select 1 from public.shops where owner_id = me and status = 'yes') then raise exception 'Vous avez déjà une boutique' using errcode = '22023'; end if;
  insert into public.shops (owner_id, name, about) values (me, btrim(p_name), nullif(btrim(p_about), ''))
    on conflict (owner_id) do update set name = excluded.name, about = excluded.about, status = 'pending' returning id into s;
  insert into private.shop_requests (shop_id, goods, items, city, phone) values (s, btrim(p_goods), p_items, btrim(p_city), regexp_replace(coalesce(p_phone, ''), '[^0-9+]', '', 'g'))
    on conflict (shop_id) do update set goods = excluded.goods, items = excluded.items, city = excluded.city, phone = excluded.phone, asked_at = now();
  return s;
end $$;
create function public.mod_shops() returns table (id uuid, name text, about text, goods text, items integer, city text, phone text, owner text, owner_handle text, member_since timestamptz, asked_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.moderator();
  return query select s.id, s.name, s.about, r.goods, r.items, r.city, r.phone, p.name, p.handle, p.created_at, r.asked_at
    from public.shops s join private.shop_requests r on r.shop_id = s.id join public.profiles p on p.id = s.owner_id where s.status = 'pending' and private.active(s.owner_id) order by r.asked_at limit 100;
end $$;
create function public.mod_shop(p_shop uuid, p_ok boolean) returns void language plpgsql security definer set search_path = '' as $$
declare o uuid;
begin
  perform private.moderator();
  update public.shops set status = case when p_ok then 'yes' else 'refused' end where id = p_shop and status = 'pending' returning owner_id into o;
  if o is null then raise exception 'Demande introuvable' using errcode = 'P0002'; end if;
  delete from private.shop_requests where shop_id = p_shop;
  perform realtime.send(jsonb_build_object('shop_id', p_shop), 'order', 'user:' || o, true);  -- son application se met à jour tout de suite
end $$;

-- Sans accord : ni article, ni photo, ni vitrine. Ces deux fonctions servent à toutes les règles de la Boutique.
create or replace function private.owns_shop(s uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.shops where id = s and owner_id = auth.uid() and status = 'yes');
$$;
create or replace function private.shop_visible(s uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.shops where id = s and status = 'yes' and (owner_id = auth.uid() or (private.active(owner_id) and not private.blocked(owner_id, auth.uid()))));
$$;
create or replace function private.on_channel_official() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.shop_id is distinct from old.shop_id and new.shop_id is not null and not exists (select 1 from public.shops where id = new.shop_id and owner_id = new.owner_id and status = 'yes')
  then raise exception 'Seule votre propre boutique peut être liée' using errcode = '22023'; end if;
  if new.official = 'yes' and new.name is distinct from old.name then new.official := 'pending'; new.official_at := now(); end if;
  return new;
end $$;
revoke execute on function public.ask_shop(text, text, text, integer, text, text), public.mod_shops(), public.mod_shop(uuid, boolean) from public, anon;
grant execute on function public.ask_shop(text, text, text, integer, text, text), public.mod_shops(), public.mod_shop(uuid, boolean) to authenticated;
-- Le compteur « à examiner » de la modération comprend les demandes de commerçant.
create or replace function public.my_settings() returns table (findable boolean, moderator boolean, suspended boolean, open_reports bigint, pause boolean)
language sql stable security definer set search_path = '' as $$
  select coalesce((select s.findable from public.settings s where s.user_id = private.uid()), true), m.ok, not private.active(private.uid()),
    case when m.ok then (select count(*) from public.reports where closed_at is null) + (select count(*) from public.shops where status = 'pending') else 0 end,
    coalesce((select s.pause from public.settings s where s.user_id = private.uid()), true)
  from (select exists (select 1 from private.moderators where user_id = private.uid()) as ok) m;
$$;
