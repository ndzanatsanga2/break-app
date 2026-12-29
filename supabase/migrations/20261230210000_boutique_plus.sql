-- Boutique : catégories, suivi de livraison (acceptée, en route, livrée) avec notifications au client, avis et notes.

alter table public.products add column category text not null default 'autre'
  check (category in ('mode', 'beaute', 'alimentation', 'maison', 'electronique', 'services', 'autre'));
grant insert (category), update (category) on public.products to authenticated;
create index products_category on public.products (category, created_at desc) where active;

-- Suivi : « en route » reste une commande acceptée, avec une date de départ et un mot du commerçant.
alter table public.orders add column accepted_at timestamptz, add column shipped_at timestamptz, add column done_at timestamptz,
  add column seller_note text check (char_length(btrim(seller_note)) between 1 and 200);

create function private.on_order_times() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status is distinct from old.status then
    if new.status = 'accepted' then new.accepted_at := now(); end if;
    if new.status in ('delivered', 'refused', 'cancelled') then new.done_at := now(); end if;
  end if;
  return new;
end $$;
create trigger break_order_times before update of status on public.orders for each row execute function private.on_order_times();

create function public.ship_order(p_order uuid, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); o public.orders;
begin
  select * into o from public.orders where id = p_order for update;
  if o.id is null or not exists (select 1 from public.shops where id = o.shop_id and owner_id = me) then raise exception 'Commande introuvable' using errcode = '22023'; end if;
  if o.status <> 'accepted' then raise exception 'Acceptez d’abord la commande' using errcode = '22023'; end if;
  update public.orders set shipped_at = coalesce(shipped_at, now()), seller_note = nullif(left(btrim(p_note), 200), ''), updated_at = now() where id = o.id;
end $$;

-- Chaque étape prévient le client, en direct et par notification.
create function private.on_order_step() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.shipped_at is distinct from old.shipped_at or new.seller_note is distinct from old.seller_note then
    perform realtime.send(jsonb_build_object('order_id', new.id), 'order', 'user:' || new.buyer_id, true);
  end if;
  if ((new.status is distinct from old.status and new.status in ('accepted', 'delivered', 'refused')) or new.shipped_at is distinct from old.shipped_at or new.seller_note is distinct from old.seller_note)
    and to_regnamespace('net') is not null and exists (select 1 from public.push_subs where user_id = new.buyer_id) then
    begin
      execute 'select net.http_post(url := $1, body := $2, headers := $3)' using 'https://ocqsblbvbaaxxorghhtp.supabase.co/functions/v1/notifier',
        jsonb_build_object('kind', 'order', 'id', new.id), jsonb_build_object('Content-Type', 'application/json', 'x-hook', (select hook from private.push_config));
    exception when others then raise warning 'notification: %', sqlerrm;
    end;
  end if;
  return null;
end $$;
create trigger break_order_step after update of status, shipped_at, seller_note on public.orders for each row execute function private.on_order_step();

-- Destinataires : le commerçant pour une nouvelle commande, le client pour chaque étape ensuite.
create or replace function public.order_targets(p_id uuid) returns table (endpoint text, p256dh text, auth text, title text, body text, tag text, url text, icon text)
language sql stable security definer set search_path = '' as $$
  select s.endpoint, s.p256dh, s.auth, 'Nouvelle commande', o.qty || ' × ' || left(o.title, 80) || ', ' || o.total || ' FCFA', 'o:' || o.id, '/?o=1', null::text
  from public.orders o join public.shops h on h.id = o.shop_id join public.push_subs s on s.user_id = h.owner_id where o.id = p_id and o.status = 'pending'
  union all
  select s.endpoint, s.p256dh, s.auth,
    case when o.status = 'delivered' then 'Commande livrée' when o.status = 'refused' then 'Commande refusée' when o.shipped_at is not null then 'Commande en route' else 'Commande acceptée' end,
    o.qty || ' × ' || left(o.title, 80) || coalesce(' · ' || o.seller_note, ''), 'o:' || o.id, '/?o=2', null::text
  from public.orders o join public.push_subs s on s.user_id = o.buyer_id where o.id = p_id and o.status in ('accepted', 'delivered', 'refused');
$$;

-- Avis : un par commande livrée, écrit par le client ; boutique et article viennent de la commande.
create table public.reviews (
  order_id uuid primary key references public.orders (id) on delete cascade,
  shop_id uuid not null references public.shops (id) on delete cascade,
  product_id uuid references public.products (id) on delete set null,
  buyer_id uuid not null references public.profiles (id) on delete cascade,
  stars smallint not null check (stars between 1 and 5),
  body text check (char_length(btrim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);
create index reviews_shop on public.reviews (shop_id, created_at desc);
alter table public.reviews enable row level security;
revoke all on public.reviews from anon, authenticated;
grant select, delete on public.reviews to authenticated;
create policy "voir les avis" on public.reviews for select to authenticated
  using (buyer_id = (select auth.uid()) or private.owns_shop(shop_id) or (private.shop_visible(shop_id) and private.sees(buyer_id)));
create policy "retirer mon avis" on public.reviews for delete to authenticated using (buyer_id = (select auth.uid()));

create function public.review_order(p_order uuid, p_stars integer, p_body text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); o public.orders;
begin
  if not private.active(me) then raise exception 'Compte suspendu' using errcode = '42501'; end if;
  select * into o from public.orders where id = p_order and buyer_id = me;
  if o.id is null or o.status <> 'delivered' then raise exception 'Seule une commande livrée peut recevoir un avis' using errcode = '22023'; end if;
  insert into public.reviews (order_id, shop_id, product_id, buyer_id, stars, body) values (o.id, o.shop_id, o.product_id, me, p_stars, nullif(btrim(p_body), ''))
  on conflict (order_id) do update set stars = excluded.stars, body = excluded.body, created_at = now();
end $$;

create function public.shop_ratings(p_shops uuid[]) returns table (shop_id uuid, stars numeric, reviews bigint)
language sql stable security definer set search_path = '' as $$
  select r.shop_id, round(avg(r.stars), 1), count(*) from public.reviews r
  where private.uid() is not null and r.shop_id = any (p_shops[1:100]) and private.shop_visible(r.shop_id) group by r.shop_id;
$$;

revoke execute on function public.ship_order(uuid, text), public.review_order(uuid, integer, text), public.shop_ratings(uuid[]), private.on_order_times(), private.on_order_step() from public, anon;
revoke execute on function private.on_order_times(), private.on_order_step() from authenticated;
grant execute on function public.ship_order(uuid, text), public.review_order(uuid, integer, text), public.shop_ratings(uuid[]) to authenticated;
