-- Break : autour de moi. Proches connectés à côté (volontaire, réciproque, jamais précis) et événements créés par les membres.
create table public.positions (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  lat numeric(5, 2) not null check (lat between -90 and 90), lon numeric(6, 2) not null check (lon between -180 and 180), -- arrondi à environ 1 km : la position exacte n'arrive jamais ici
  updated_at timestamptz not null default now()
);
alter table public.positions enable row level security; revoke all on public.positions from anon, authenticated;
create function private.km(a1 numeric, o1 numeric, a2 numeric, o2 numeric) returns double precision language sql immutable set search_path = '' as $$
  select 12742 * asin(least(1, sqrt(power(sin(radians((a2 - a1)::float8) / 2), 2) + cos(radians(a1::float8)) * cos(radians(a2::float8)) * power(sin(radians((o2 - o1)::float8) / 2), 2)))); $$;
-- Deux personnes qui se sont écrit toutes les deux, et qui ne se sont pas bloquées.
create function private.friends(a uuid, b uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select not private.blocked(a, b) and exists (select 1 from public.conversations c where c.direct_key = least(a::text, b::text) || ':' || greatest(a::text, b::text)
    and (c.created_by = a or exists (select 1 from public.messages m where m.conversation_id = c.id and m.sender_id = a)) and (c.created_by = b or exists (select 1 from public.messages m where m.conversation_id = c.id and m.sender_id = b))); $$;
create function public.share_position(p_lat numeric, p_lon numeric) returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.positions (user_id, lat, lon) values (private.uid(), round(p_lat, 2), round(p_lon, 2)) on conflict (user_id) do update set lat = excluded.lat, lon = excluded.lon, updated_at = now();
end $$;
create function public.stop_position() returns void language sql security definer set search_path = '' as $$ delete from public.positions where user_id = private.uid(); $$;
-- Réciproque : il faut partager pour voir. On ne donne qu'une distance entière, au moins 1 km.
create function public.friends_near(p_km int default 30) returns table (id uuid, name text, handle text, avatar_url text, km int, updated_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.id, p.name, p.handle, p.avatar_url, greatest(1, round(private.km(me.lat, me.lon, o.lat, o.lon)))::int, o.updated_at
  from public.positions me join public.positions o on o.user_id <> me.user_id and o.updated_at > now() - interval '30 minutes' join public.profiles p on p.id = o.user_id
  where me.user_id = private.uid() and me.updated_at > now() - interval '30 minutes' and private.km(me.lat, me.lon, o.lat, o.lon) <= least(greatest(p_km, 1), 50) and private.friends(me.user_id, o.user_id)
  order by private.km(me.lat, me.lon, o.lat, o.lon), p.name limit 100; $$;

create table public.events (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 3 and 80), details text check (char_length(details) <= 1000),
  kind text not null default 'autre' check (kind in ('musique', 'sport', 'culture', 'fete', 'repas', 'famille', 'autre')),
  place text not null check (char_length(btrim(place)) between 2 and 160), lat numeric(8, 5) not null check (lat between -90 and 90), lon numeric(8, 5) not null check (lon between -180 and 180),
  starts_at timestamptz not null, ends_at timestamptz, created_at timestamptz not null default now(), check (ends_at is null or ends_at > starts_at)
);
create index on public.events (user_id); create index on public.events (starts_at); create index on public.events (lat, lon);
create table public.event_going (event_id uuid not null references public.events (id) on delete cascade, user_id uuid not null references public.profiles (id) on delete cascade, primary key (event_id, user_id));
create index on public.event_going (user_id);
alter table public.events enable row level security; alter table public.event_going enable row level security;
revoke all on public.events, public.event_going from anon, authenticated;
grant select, delete, insert (id, user_id, title, details, kind, place, lat, lon, starts_at, ends_at) on public.events to authenticated;
grant select, delete, insert (event_id, user_id) on public.event_going to authenticated;
create policy "mes evenements" on public.events for select to authenticated using (user_id = (select auth.uid()));
create policy "creer un evenement" on public.events for insert to authenticated with check (user_id = (select auth.uid()) and private.active(user_id) and starts_at > now() - interval '1 hour' and starts_at < now() + interval '1 year');
create policy "retirer mon evenement" on public.events for delete to authenticated using (user_id = (select auth.uid()));
create policy "mes participations" on public.event_going for select to authenticated using (user_id = (select auth.uid()));
create policy "participer" on public.event_going for insert to authenticated with check (user_id = (select auth.uid()));
create policy "ne plus participer" on public.event_going for delete to authenticated using (user_id = (select auth.uid()));
create function private.on_event() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.events where user_id = new.user_id and starts_at > now()) > 10 then raise exception 'Vous avez déjà 10 événements à venir' using errcode = '22023'; end if; return null;
end $$;
create trigger break_event after insert on public.events for each row execute function private.on_event();
create function public.events_near(p_lat numeric, p_lon numeric, p_km int default 30)
returns table (id uuid, user_id uuid, host text, host_avatar text, title text, details text, kind text, place text, lat numeric, lon numeric, starts_at timestamptz, ends_at timestamptz, km double precision, going bigint, mine boolean, friends text[])
language sql stable security definer set search_path = '' as $$
  select e.id, e.user_id, p.name, p.avatar_url, e.title, e.details, e.kind, e.place, e.lat, e.lon, e.starts_at, e.ends_at, private.km(p_lat, p_lon, e.lat, e.lon),
    (select count(*) from public.event_going g where g.event_id = e.id), exists (select 1 from public.event_going g where g.event_id = e.id and g.user_id = private.uid()),
    array(select f.name from public.event_going g join public.profiles f on f.id = g.user_id where g.event_id = e.id and g.user_id <> private.uid() and private.friends(private.uid(), g.user_id) order by f.name limit 5)
  from public.events e join public.profiles p on p.id = e.user_id
  where private.uid() is not null and coalesce(e.ends_at, e.starts_at + interval '4 hours') > now() and e.lat between p_lat - 0.6 and p_lat + 0.6 and private.km(p_lat, p_lon, e.lat, e.lon) <= least(greatest(p_km, 1), 50)
    and private.active(e.user_id) and not private.blocked(private.uid(), e.user_id) order by e.starts_at limit 200; $$;

alter table public.reports drop constraint reports_kind_check, add constraint reports_kind_check check (kind in ('user', 'message', 'channel', 'post', 'status', 'pause', 'event'));
create or replace function public.report(p_kind text, p_target uuid, p_reason text, p_details text default null, p_excerpt text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); who uuid; txt text;
begin
  if (select count(*) from public.reports where reporter_id = me and created_at > now() - interval '1 day') >= 30 then raise exception 'Trop de signalements aujourd’hui' using errcode = '22023'; end if;
  if p_kind = 'user' then select id, name || ' @' || handle || coalesce(' : ' || about, '') into who, txt from public.profiles where id = p_target;
  elsif p_kind = 'message' then select sender_id, case when enc is null then coalesce(body, '') else 'Message chiffré, texte fourni par la personne qui signale : ' || left(coalesce(p_excerpt, ''), 1500) end || coalesce(' [' || file_name || ']', '') into who, txt from public.messages where id = p_target and deleted_at is null and private.is_member(conversation_id);
  elsif p_kind = 'channel' then select owner_id, name || coalesce(' : ' || description, '') into who, txt from public.channels where id = p_target;
  elsif p_kind = 'post' then select c.owner_id, coalesce(p.body, '') || coalesce(' [' || p.file_name || ']', '') into who, txt from public.posts p join public.channels c on c.id = p.channel_id where p.id = p_target;
  elsif p_kind = 'status' then select user_id, coalesce(body, '') || coalesce(' [' || file_name || ']', '') into who, txt from public.statuses where id = p_target and private.is_contact(user_id);
  elsif p_kind = 'pause' then select user_id, coalesce(body, '') || case when file_path is null then '' else ' [photo]' end into who, txt from public.pause_answers where id = p_target and private.is_contact(user_id);
  elsif p_kind = 'event' then select user_id, title || ' : ' || coalesce(details, '') || ' (' || place || ')' into who, txt from public.events where id = p_target; end if;
  if who is null or who = me then raise exception 'Contenu introuvable' using errcode = 'P0002'; end if;
  insert into public.reports (reporter_id, accused_id, kind, target_id, reason, details, excerpt) values (me, who, p_kind, p_target, p_reason, nullif(btrim(left(p_details, 500)), ''), left(txt, 2000)) on conflict do nothing;
end $$;
create or replace function public.mod_act(p_report uuid, p_action text) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.reports;
begin
  perform private.moderator(); select * into r from public.reports where id = p_report;
  if r.id is null then raise exception 'Signalement introuvable' using errcode = 'P0002'; end if;
  if p_action = 'supprimer' then
    if r.kind = 'message' then update public.messages set body = null, enc = null, ek = null, file_path = null, file_name = null, file_type = null, file_size = null, file_w = null, file_h = null, file_ms = null, file_wave = null, deleted_at = now() where id = r.target_id and deleted_at is null;
    elsif r.kind = 'post' then delete from public.posts where id = r.target_id; elsif r.kind = 'channel' then delete from public.channels where id = r.target_id; elsif r.kind = 'status' then delete from public.statuses where id = r.target_id; elsif r.kind = 'pause' then delete from public.pause_answers where id = r.target_id; elsif r.kind = 'event' then delete from public.events where id = r.target_id;
    else raise exception 'Rien à supprimer' using errcode = '22023'; end if;
  elsif p_action = 'suspendre' then
    if r.accused_id is null or exists (select 1 from private.moderators where user_id = r.accused_id) then raise exception 'Ce compte ne peut pas être suspendu' using errcode = '22023'; end if;
    insert into private.suspensions (user_id) values (r.accused_id) on conflict do nothing;
  elsif p_action = 'retablir' then delete from private.suspensions where user_id = r.accused_id; return;
  elsif p_action <> 'classer' then raise exception 'Action inconnue' using errcode = '22023'; end if;
  update public.reports set closed_at = now(), outcome = p_action where id = p_report or (p_action <> 'classer' and kind = r.kind and target_id = r.target_id and closed_at is null);
end $$;

revoke execute on function private.km(numeric, numeric, numeric, numeric), private.friends(uuid, uuid), private.on_event() from public, anon, authenticated;
revoke execute on function public.share_position(numeric, numeric), public.stop_position(), public.friends_near(int), public.events_near(numeric, numeric, int) from public, anon;
grant execute on function public.share_position(numeric, numeric), public.stop_position(), public.friends_near(int), public.events_near(numeric, numeric, int) to authenticated;
-- Une position ne survit pas à une heure de silence ; un événement passé disparaît après un mois.
do $$ begin if exists (select 1 from pg_extension where extname = 'pg_cron') then perform cron.schedule('break-autour', '*/10 * * * *', $c$delete from public.positions where updated_at < now() - interval '1 hour'; delete from public.events where starts_at < now() - interval '30 days'$c$); end if; end $$;
