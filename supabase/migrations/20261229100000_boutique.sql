-- Break : la Boutique. Chaque membre peut ouvrir une boutique, publier des articles et recevoir des commandes. Prix entiers en FCFA, pas de paiement en ligne.
create table public.shops (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references public.profiles (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 60),
  about text check (char_length(about) <= 500),
  created_at timestamptz not null default now()
);
create table public.products (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 2 and 80),
  details text check (char_length(details) <= 2000),
  price integer not null check (price between 1 and 100000000),
  photos text[] not null check (cardinality(photos) between 1 and 5),
  active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index on public.products (created_at desc) where active; create index on public.products (shop_id);
-- Le titre et le prix sont recopiés au moment de la commande : modifier l'article ne change pas une commande passée.
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  product_id uuid references public.products (id) on delete set null,
  buyer_id uuid not null references public.profiles (id) on delete cascade,
  title text not null, price integer not null, qty integer not null check (qty between 1 and 99), total bigint not null,
  phone text not null check (phone ~ '^\+?[0-9]{8,15}$'),
  place text not null check (char_length(btrim(place)) between 3 and 200),
  note text check (char_length(note) <= 500),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'refused', 'delivered', 'cancelled')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index on public.orders (shop_id, created_at desc); create index on public.orders (buyer_id, created_at desc);

create function private.owns_shop(s uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.shops where id = s and owner_id = auth.uid());
$$;
-- Une boutique se voit si son commerçant n'est pas suspendu et qu'aucun des deux n'a bloqué l'autre.
create function private.shop_visible(s uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.shops where id = s and (owner_id = auth.uid() or (private.active(owner_id) and not private.blocked(owner_id, auth.uid()))));
$$;
revoke execute on function private.owns_shop(uuid), private.shop_visible(uuid) from public, anon;
grant execute on function private.owns_shop(uuid), private.shop_visible(uuid) to authenticated;

alter table public.shops enable row level security; alter table public.products enable row level security; alter table public.orders enable row level security;
revoke all on public.shops, public.products, public.orders from anon, authenticated;
grant select, delete on public.shops, public.products to authenticated;
grant insert (owner_id, name, about) on public.shops to authenticated; grant update (name, about) on public.shops to authenticated;
grant insert (id, shop_id, title, details, price, photos, active) on public.products to authenticated;
grant update (title, details, price, photos, active) on public.products to authenticated;
grant select on public.orders to authenticated;  -- commander et changer l'état passent par les fonctions ci-dessous

create policy "voir les boutiques" on public.shops for select to authenticated using (owner_id = (select auth.uid()) or private.shop_visible(id));
create policy "ouvrir ma boutique" on public.shops for insert to authenticated with check (owner_id = (select auth.uid()) and private.active(owner_id));
create policy "modifier ma boutique" on public.shops for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "fermer ma boutique" on public.shops for delete to authenticated using (owner_id = (select auth.uid()));
create policy "voir les articles" on public.products for select to authenticated using (private.owns_shop(shop_id) or (active and private.shop_visible(shop_id)));
create policy "publier un article" on public.products for insert to authenticated with check (private.owns_shop(shop_id) and private.active((select auth.uid())));
create policy "modifier mon article" on public.products for update to authenticated using (private.owns_shop(shop_id)) with check (private.owns_shop(shop_id));
create policy "retirer mon article" on public.products for delete to authenticated using (private.owns_shop(shop_id));
create policy "mes commandes" on public.orders for select to authenticated using (buyer_id = (select auth.uid()) or private.owns_shop(shop_id));

-- Photos des articles : avatars/<boutique>/<photo>.jpg, déposées par le commerçant.
create or replace function private.avatar_allowed(n text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare a uuid;
begin
  if n !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f-]{36}\.jpg$' then return false; end if;
  a := split_part(n, '/', 1)::uuid;
  return a = auth.uid() or private.is_admin(a) or private.owns_channel(a) or private.owns_shop(a);
end $$;
create function private.on_product() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from unnest(new.photos) p where p is null or p !~ ('^https://ocqsblbvbaaxxorghhtp\.supabase\.co/storage/v1/object/public/avatars/' || new.shop_id || '/[0-9a-f-]{36}\.jpg$'))
  then raise exception 'Photo refusée' using errcode = '22023'; end if;
  new.updated_at := now(); if tg_op = 'INSERT' then new.created_at := now(); end if;
  return new;
end $$;
create trigger break_product before insert or update on public.products for each row execute function private.on_product();

-- Commander : le prix, le titre et la boutique viennent de la base, jamais du téléphone.
create function public.place_order(p_product uuid, p_qty integer, p_phone text, p_place text, p_note text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); p public.products; s public.shops; o uuid;
begin
  if not private.active(me) then raise exception 'Compte suspendu' using errcode = '42501'; end if;
  select * into p from public.products where id = p_product and active; select * into s from public.shops where id = p.shop_id;
  if p.id is null or not private.active(s.owner_id) or private.blocked(s.owner_id, me) then raise exception 'Article indisponible' using errcode = '22023'; end if;
  if s.owner_id = me then raise exception 'C’est votre propre article' using errcode = '22023'; end if;
  if (select count(*) from public.orders where buyer_id = me and created_at > now() - interval '1 day') >= 30 then raise exception 'Trop de commandes aujourd’hui' using errcode = '22023'; end if;
  insert into public.orders (shop_id, product_id, buyer_id, title, price, qty, total, phone, place, note)
  values (s.id, p.id, me, p.title, p.price, p_qty, p.price::bigint * p_qty, regexp_replace(coalesce(p_phone, ''), '[^0-9+]', '', 'g'), btrim(p_place), nullif(btrim(coalesce(p_note, '')), ''))
  returning id into o;
  return o;
end $$;
-- Commerçant : en attente → acceptée ou refusée, acceptée → livrée ou refusée. Client : en attente → annulée.
create function public.set_order_status(p_order uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); o public.orders; seller boolean;
begin
  select * into o from public.orders where id = p_order for update;
  if o.id is null then raise exception 'Commande introuvable' using errcode = '22023'; end if;
  seller := exists (select 1 from public.shops where id = o.shop_id and owner_id = me);
  if not ((seller and ((o.status = 'pending' and p_status in ('accepted', 'refused')) or (o.status = 'accepted' and p_status in ('delivered', 'refused'))))
    or (o.buyer_id = me and o.status = 'pending' and p_status = 'cancelled')) then raise exception 'Changement refusé' using errcode = '22023'; end if;
  update public.orders set status = p_status, updated_at = now() where id = o.id;
end $$;
revoke execute on function public.place_order(uuid, integer, text, text, text), public.set_order_status(uuid, text) from public, anon;
grant execute on function public.place_order(uuid, integer, text, text, text), public.set_order_status(uuid, text) to authenticated;

-- Prévient le client et le commerçant en direct, et le commerçant par notification quand une commande arrive.
create function private.on_order() returns trigger language plpgsql security definer set search_path = '' as $$
declare seller uuid := (select owner_id from public.shops where id = new.shop_id);
begin
  perform realtime.send(jsonb_build_object('order_id', new.id), 'order', 'user:' || u, true) from unnest(array[seller, new.buyer_id]) u;
  if tg_op = 'INSERT' and to_regnamespace('net') is not null and exists (select 1 from public.push_subs where user_id = seller) then
    begin
      execute 'select net.http_post(url := $1, body := $2, headers := $3)' using 'https://ocqsblbvbaaxxorghhtp.supabase.co/functions/v1/notifier',
        jsonb_build_object('kind', 'order', 'id', new.id), jsonb_build_object('Content-Type', 'application/json', 'x-hook', (select hook from private.push_config));
    exception when others then raise warning 'notification: %', sqlerrm;  -- la commande passe toujours, même sans notification
    end;
  end if;
  return null;
end $$;
create trigger break_order after insert or update of status on public.orders for each row execute function private.on_order();
create function public.order_targets(p_id uuid) returns table (endpoint text, p256dh text, auth text, title text, body text, tag text, url text, icon text)
language sql stable security definer set search_path = '' as $$
  select s.endpoint, s.p256dh, s.auth, 'Nouvelle commande', o.qty || ' × ' || left(o.title, 80) || ', ' || o.total || ' FCFA', 'o:' || o.id, '/?o=1', null::text
  from public.orders o join public.shops h on h.id = o.shop_id join public.push_subs s on s.user_id = h.owner_id where o.id = p_id and o.status = 'pending';
$$;
revoke execute on function private.on_order(), private.on_product(), public.order_targets(uuid) from public, anon, authenticated;
grant execute on function public.order_targets(uuid) to service_role;
