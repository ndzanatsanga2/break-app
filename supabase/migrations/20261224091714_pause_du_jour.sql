-- Break : la Pause du jour. Une question par jour, à une heure surprise ; on voit les réponses de ses proches après avoir répondu.
create table private.pause_bank (id int generated always as identity primary key, question text not null unique, photo boolean not null, used_on date);
alter table private.pause_bank enable row level security;
insert into private.pause_bank (question, photo) values
  ('Montre ce que tu vois là, maintenant.', true),
  ('Quelle chanson tourne dans ta tête aujourd’hui ?', false),
  ('Ton repas du jour en photo !', true),
  ('Qu’est-ce qui t’a fait sourire aujourd’hui ?', false),
  ('Montre le ciel au-dessus de toi.', true),
  ('Si tu pouvais être ailleurs ce soir, ce serait où ?', false),
  ('La dernière photo drôle de ta galerie.', true),
  ('Une bonne nouvelle, même toute petite ?', false),
  ('Montre ton coin préféré chez toi.', true),
  ('Quel plat te rappelle ton enfance ?', false),
  ('Tes chaussures du jour !', true),
  ('Un mot pour décrire ta journée ?', false),
  ('Montre quelque chose de jaune autour de toi.', true),
  ('Le meilleur conseil qu’on t’a donné ?', false),
  ('Ta tête du moment, sans filtre.', true),
  ('Quel film pourrais-tu revoir cent fois ?', false),
  ('Montre ta table ou ton bureau, sans ranger.', true),
  ('Qui aimerais-tu remercier aujourd’hui ?', false),
  ('Montre un objet que tu gardes depuis longtemps.', true),
  ('Plutôt mer ou montagne, et pourquoi ?', false),
  ('La vue depuis ta fenêtre.', true),
  ('Quelle est ta petite victoire de la semaine ?', false),
  ('Montre ce que tu bois.', true),
  ('Si tu gagnais un jour de congé demain, tu ferais quoi ?', false),
  ('Une photo d’un voyage qui te manque.', true),
  ('Quel talent aimerais-tu avoir ?', false),
  ('Montre un détail joli que personne ne remarque.', true),
  ('Ton surnom préféré, et d’où il vient ?', false),
  ('Montre ta main et ce qu’elle tient.', true),
  ('Quel est ton plat signature en cuisine ?', false),
  ('Un souvenir d’école en une phrase ?', false),
  ('Montre une plante, un arbre ou une fleur près de toi.', true),
  ('Quelle odeur te rend heureux ou heureuse ?', false),
  ('La dernière chose que tu as achetée.', true),
  ('Si ta journée était un émoji ?', false),
  ('Montre ton moyen de transport du jour.', true),
  ('Que dirais-tu à la personne que tu étais à 15 ans ?', false),
  ('Montre quelque chose de fait à la main.', true),
  ('Quel lieu de ta ville faut-il absolument connaître ?', false),
  ('Ton animal, ou celui d’un proche !', true),
  ('Le pire film que tu as vu ?', false),
  ('Montre ton sac, ta poche ou ton tiroir.', true),
  ('Qu’as-tu appris cette semaine ?', false),
  ('Montre une ombre ou un reflet.', true),
  ('Quel super-pouvoir, mais seulement le lundi ?', false),
  ('Ta place préférée pour faire une pause.', true),
  ('Quelle fête aimes-tu le plus, et pourquoi ?', false),
  ('Montre trois choses de la même couleur.', true),
  ('Un mot de ta langue ou de ta région que tu adores ?', false),
  ('Montre ton goûter.', true),
  ('Avec qui aimerais-tu dîner ce soir ?', false),
  ('La dernière capture d’écran que tu peux montrer.', true),
  ('Quelle est la chose la plus drôle entendue cette semaine ?', false),
  ('Montre une vieille photo de toi.', true),
  ('Que fais-tu quand tu as cinq minutes à toi ?', false),
  ('Montre le chemin que tu prends tous les jours.', true),
  ('Quel est ton plus beau souvenir de cette année ?', false),
  ('Montre un livre, un magazine ou un écran que tu regardes.', true),
  ('Plutôt lève-tôt ou couche-tard ?', false),
  ('Montre quelque chose qui te calme.', true);

create table public.pauses (
  day date primary key, id uuid not null unique default gen_random_uuid(),
  question text not null, photo boolean not null, opens_at timestamptz not null, announced boolean not null default false
);
create index on public.pauses (opens_at);
create table public.pause_answers (
  id uuid primary key default gen_random_uuid(),
  day date not null references public.pauses (day) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  body text check (char_length(btrim(body)) between 1 and 500),
  file_path text, file_type text check (file_type ~ '^image/[a-z0-9.+-]+$' and char_length(file_type) <= 120),
  file_w int check (file_w between 1 and 100000), file_h int check (file_h between 1 and 100000),
  created_at timestamptz not null default now(),
  unique (day, user_id), check (body is not null or file_path is not null), check ((file_path is null) = (file_type is null)),
  check (file_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}(\.[a-z0-9]{1,8})?$' and file_path like user_id || '/' || user_id || '/%')
);
create index on public.pause_answers (user_id, day);
create index on public.pause_answers (file_path) where file_path is not null;
create table public.pause_likes (
  answer_id uuid not null references public.pause_answers (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade, primary key (answer_id, user_id)
);
create index on public.pause_likes (user_id);

create function private.current_pause() returns date language sql stable security definer set search_path = '' as $$ select day from public.pauses where opens_at <= now() order by opens_at desc limit 1; $$;
create function private.answered(d date) returns boolean language sql stable security definer set search_path = '' as $$ select exists (select 1 from public.pause_answers where day = d and user_id = (select auth.uid())); $$;

alter table public.pauses enable row level security; alter table public.pause_answers enable row level security; alter table public.pause_likes enable row level security;
revoke all on public.pauses, public.pause_answers, public.pause_likes from anon, authenticated;
grant select, delete, insert (id, day, user_id, body, file_path, file_type, file_w, file_h) on public.pause_answers to authenticated;
grant select, delete, insert (answer_id, user_id) on public.pause_likes to authenticated;
create policy "voir apres avoir repondu" on public.pause_answers for select to authenticated using (user_id = (select auth.uid()) or (private.answered(day) and private.is_contact(user_id)));
create policy "repondre a la pause" on public.pause_answers for insert to authenticated with check (user_id = (select auth.uid()) and private.active(user_id) and day = private.current_pause());
create policy "retirer ma reponse" on public.pause_answers for delete to authenticated using (user_id = (select auth.uid()));
create policy "voir les coeurs" on public.pause_likes for select to authenticated using (user_id = (select auth.uid()) or exists (select 1 from public.pause_answers a where a.id = answer_id));
create policy "aimer" on public.pause_likes for insert to authenticated with check (user_id = (select auth.uid()) and exists (select 1 from public.pause_answers a where a.id = answer_id and a.user_id <> (select auth.uid())));
create policy "ne plus aimer" on public.pause_likes for delete to authenticated using (user_id = (select auth.uid()));

-- La pause en cours. Avant de répondre, on sait seulement qui a répondu.
create function public.pause_now() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := private.uid(); p public.pauses; done boolean; n int := 0; r record;
begin
  select * into p from public.pauses where day = private.current_pause(); if p.day is null then return null; end if;
  done := private.answered(p.day);
  for r in select exists (select 1 from public.pause_answers a where a.day = q.day and a.user_id = me) as ok, q.day from public.pauses q where q.opens_at <= now() order by q.opens_at desc limit 400 loop
    if r.ok then n := n + 1; elsif r.day <> p.day then exit; end if;
  end loop;
  return jsonb_build_object('day', p.day, 'question', p.question, 'photo', p.photo, 'opens_at', p.opens_at, 'answered', done, 'streak', n,
    'friends', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name, 'avatar_url', f.avatar_url) order by a.created_at), '[]') from public.pause_answers a join public.profiles f on f.id = a.user_id where a.day = p.day and a.user_id <> me and private.is_contact(a.user_id)),
    'answers', case when done then (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'user_id', a.user_id, 'name', f.name, 'avatar_url', f.avatar_url, 'body', a.body, 'file_path', a.file_path, 'file_type', a.file_type, 'file_w', a.file_w, 'file_h', a.file_h, 'created_at', a.created_at,
      'likes', (select count(*) from public.pause_likes l where l.answer_id = a.id), 'liked', exists (select 1 from public.pause_likes l where l.answer_id = a.id and l.user_id = me)) order by a.user_id = me desc, a.created_at desc), '[]')
      from public.pause_answers a join public.profiles f on f.id = a.user_id where a.day = p.day and (a.user_id = me or private.is_contact(a.user_id))) else '[]' end);
end $$;

-- Chaque minute : prépare la pause de demain, et annonce celle qui vient de s'ouvrir (entre 12 h et 20 h, heure de Paris).
create function private.plan_pause(d date) returns void language plpgsql security definer set search_path = '' as $$
declare q private.pause_bank;
begin
  if exists (select 1 from public.pauses where day = d) then return; end if;
  select * into q from private.pause_bank order by used_on nulls first, random() limit 1;
  insert into public.pauses (day, question, photo, opens_at) values (d, q.question, q.photo, ((d + time '12:00') + random() * interval '8 hours') at time zone 'Europe/Paris') on conflict do nothing;
  update private.pause_bank set used_on = d where id = q.id;
end $$;
create function private.tick_pause() returns void language plpgsql security definer set search_path = '' as $$
declare p public.pauses; t date := (now() at time zone 'Europe/Paris')::date;
begin
  perform private.plan_pause(t); perform private.plan_pause(t + 1);
  update public.pauses set announced = true where day = (select day from public.pauses where opens_at <= now() and not announced order by opens_at desc limit 1) returning * into p;
  if p.day is null or p.opens_at < now() - interval '2 hours' or to_regnamespace('net') is null then return; end if;
  execute 'select net.http_post(url := $1, body := $2, headers := $3)' using 'https://ocqsblbvbaaxxorghhtp.supabase.co/functions/v1/notifier',
    jsonb_build_object('kind', 'pause', 'id', p.id), jsonb_build_object('Content-Type', 'application/json', 'x-hook', (select hook from private.push_config));
end $$;

-- Notification de la pause, que chacun peut couper.
alter table public.settings add column pause boolean not null default true;
grant insert (pause), update (pause) on public.settings to authenticated;
drop function public.my_settings();
create function public.my_settings() returns table (findable boolean, moderator boolean, suspended boolean, open_reports bigint, pause boolean)
language sql stable security definer set search_path = '' as $$
  select coalesce((select s.findable from public.settings s where s.user_id = private.uid()), true), m.ok, not private.active(private.uid()), case when m.ok then (select count(*) from public.reports where closed_at is null) else 0 end,
    coalesce((select s.pause from public.settings s where s.user_id = private.uid()), true)
  from (select exists (select 1 from private.moderators where user_id = private.uid()) as ok) m;
$$;
create function public.pause_targets(p_id uuid, p_after text default '') returns table (endpoint text, p256dh text, auth text, title text, body text, tag text, url text, icon text)
language sql stable security definer set search_path = '' as $$
  select s.endpoint, s.p256dh, s.auth, 'La Pause du jour', p.question, 'pause', '/?p=1', null::text from public.pauses p cross join public.push_subs s left join public.settings t on t.user_id = s.user_id
  where p.id = p_id and p.opens_at <= now() and coalesce(t.pause, true) and s.endpoint > p_after and private.active(s.user_id) order by s.endpoint limit 500;
$$;

-- Fichiers, ménage et signalement : mêmes règles que pour les statuts.
create or replace function public.readable_files(p_paths text[]) returns setof text
language plpgsql stable security definer set search_path = '' as $$
declare n text; a uuid; me uuid := private.uid();
begin
  foreach n in array p_paths[1:200] loop
    continue when n is null or n !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f-]{36}/[0-9a-f-]{36}(\.[a-z0-9]{1,8}){0,2}$';
    a := split_part(n, '/', 1)::uuid;
    if private.is_member(a) or exists (select 1 from public.channels where id = a)
      or exists (select 1 from public.statuses s where s.file_path in (n, regexp_replace(n, '\.jpg$', '')) and (s.user_id = me or (s.expires_at > now() and private.is_contact(s.user_id))))
      or exists (select 1 from public.pause_answers s where s.file_path = n and (s.user_id = me or (private.answered(s.day) and private.is_contact(s.user_id))))
    then return next n; end if;
  end loop;
end $$;
create or replace function public.expired_files() returns setof text
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.statuses where expires_at < now(); delete from public.pause_answers where created_at < now() - interval '7 days';
  return query select u.path from public.uploads u where u.ended_at is null
    and u.created_at < now() - case when split_part(u.path, '/', 1) = split_part(u.path, '/', 2) then interval '25 hours' else interval '2 days' end
    and not exists (select 1 from public.messages x where x.file_path = u.path)
    and not exists (select 1 from public.posts x where x.file_path = u.path)
    and not exists (select 1 from public.statuses x where x.file_path = u.path)
    and not exists (select 1 from public.pause_answers x where x.file_path = u.path)
    order by u.created_at limit 50;
end $$;
alter table public.reports drop constraint reports_kind_check, add constraint reports_kind_check check (kind in ('user', 'message', 'channel', 'post', 'status', 'pause'));
create or replace function public.report(p_kind text, p_target uuid, p_reason text, p_details text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); who uuid; txt text;
begin
  if (select count(*) from public.reports where reporter_id = me and created_at > now() - interval '1 day') >= 30 then raise exception 'Trop de signalements aujourd’hui' using errcode = '22023'; end if;
  if p_kind = 'user' then select id, name || ' @' || handle || coalesce(' : ' || about, '') into who, txt from public.profiles where id = p_target;
  elsif p_kind = 'message' then select sender_id, coalesce(body, '') || coalesce(' [' || file_name || ']', '') into who, txt from public.messages where id = p_target and deleted_at is null and private.is_member(conversation_id);
  elsif p_kind = 'channel' then select owner_id, name || coalesce(' : ' || description, '') into who, txt from public.channels where id = p_target;
  elsif p_kind = 'post' then select c.owner_id, coalesce(p.body, '') || coalesce(' [' || p.file_name || ']', '') into who, txt from public.posts p join public.channels c on c.id = p.channel_id where p.id = p_target;
  elsif p_kind = 'status' then select user_id, coalesce(body, '') || coalesce(' [' || file_name || ']', '') into who, txt from public.statuses where id = p_target and private.is_contact(user_id);
  elsif p_kind = 'pause' then select user_id, coalesce(body, '') || case when file_path is null then '' else ' [photo]' end into who, txt from public.pause_answers where id = p_target and private.is_contact(user_id); end if;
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
    if r.kind = 'message' then update public.messages set body = null, file_path = null, file_name = null, file_type = null, file_size = null, file_w = null, file_h = null, file_ms = null, file_wave = null, deleted_at = now() where id = r.target_id and deleted_at is null;
    elsif r.kind = 'post' then delete from public.posts where id = r.target_id; elsif r.kind = 'channel' then delete from public.channels where id = r.target_id; elsif r.kind = 'status' then delete from public.statuses where id = r.target_id; elsif r.kind = 'pause' then delete from public.pause_answers where id = r.target_id;
    else raise exception 'Rien à supprimer' using errcode = '22023'; end if;
  elsif p_action = 'suspendre' then
    if r.accused_id is null or exists (select 1 from private.moderators where user_id = r.accused_id) then raise exception 'Ce compte ne peut pas être suspendu' using errcode = '22023'; end if;
    insert into private.suspensions (user_id) values (r.accused_id) on conflict do nothing;
  elsif p_action = 'retablir' then delete from private.suspensions where user_id = r.accused_id; return;
  elsif p_action <> 'classer' then raise exception 'Action inconnue' using errcode = '22023'; end if;
  update public.reports set closed_at = now(), outcome = p_action where id = p_report or (p_action <> 'classer' and kind = r.kind and target_id = r.target_id and closed_at is null);
end $$;

revoke execute on function private.current_pause(), private.answered(date), private.plan_pause(date), private.tick_pause() from public, anon, authenticated;
grant execute on function private.current_pause(), private.answered(date) to authenticated;
revoke execute on function public.pause_now(), public.my_settings() from public, anon; grant execute on function public.pause_now(), public.my_settings() to authenticated;
revoke execute on function public.pause_targets(uuid, text) from public, anon, authenticated; grant execute on function public.pause_targets(uuid, text) to service_role;
do $$ begin if exists (select 1 from pg_extension where extname = 'pg_cron') then perform cron.schedule('break-pause', '* * * * *', 'select private.tick_pause()'); end if; end $$;
