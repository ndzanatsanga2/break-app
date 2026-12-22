-- Break, étape 5 : appels audio et vidéo. LiveKit transporte le son et l'image ; la base sait qui appelle qui.
create table public.calls (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  started_by uuid references public.profiles (id) on delete set null,
  video boolean not null default false,
  created_at timestamptz not null default now(),
  answered_at timestamptz,
  ended_at timestamptz
);
create unique index calls_one_active on public.calls (conversation_id) where ended_at is null;
create index on public.calls (conversation_id, created_at desc);
create index on public.calls (started_by, created_at);
create table public.call_people (
  call_id uuid not null references public.calls (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz,
  seen_at timestamptz,
  left_at timestamptz,
  declined_at timestamptz,
  primary key (call_id, user_id)
);
create index on public.call_people (user_id);
alter table public.calls enable row level security;
alter table public.call_people enable row level security;
revoke all on public.calls, public.call_people from anon, authenticated;
grant select on public.calls, public.call_people to authenticated;
create policy "voir les appels de mes discussions" on public.calls for select to authenticated using (private.is_member(conversation_id));
create policy "voir qui participe" on public.call_people for select to authenticated
  using (exists (select 1 from public.calls c where c.id = call_id));

-- Un appel dont plus personne ne donne signe de vie est terminé (application fermée, batterie vide).
create function private.close_stale_calls(p_conversation uuid default null) returns void
language sql security definer set search_path = '' as $$
  update public.calls c set ended_at = coalesce((select max(coalesce(p.left_at, p.seen_at)) from public.call_people p where p.call_id = c.id), now())
  where c.ended_at is null and (p_conversation is null or c.conversation_id = p_conversation)
    and not exists (select 1 from public.call_people p where p.call_id = c.id and p.left_at is null and p.seen_at > now() - interval '75 seconds');
$$;

create function public.start_call(p_conversation uuid, p_video boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); c uuid; k text; other uuid;
begin
  if not private.is_member(p_conversation) then raise exception 'Discussion introuvable' using errcode = 'P0002'; end if;
  select kind into k from public.conversations where id = p_conversation for update;
  -- Un inconnu ne peut pas faire sonner quelqu'un qui ne lui a jamais parlé.
  if k = 'direct' then
    select user_id into other from public.members where conversation_id = p_conversation and user_id <> me;
    if other is null then raise exception 'Cette personne n’est plus sur Break' using errcode = '22023'; end if;
    if not private.is_contact(other) then raise exception 'Cette personne doit d’abord vous répondre' using errcode = '22023'; end if;
  end if;
  perform private.close_stale_calls(p_conversation);
  select id into c from public.calls where conversation_id = p_conversation and ended_at is null;
  if c is null then
    if (select count(*) from public.calls where started_by = me and created_at > now() - interval '1 hour') >= 40 then raise exception 'Trop d’appels, patientez un peu' using errcode = '22023'; end if;
    insert into public.calls (conversation_id, started_by, video) values (p_conversation, me, coalesce(p_video, false)) returning id into c;
    insert into public.call_people (call_id, user_id, joined_at, seen_at) values (c, me, now(), now());
  else perform public.join_call(c); end if;
  return c;
end $$;

create function public.join_call(p_call uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); r public.calls;
begin
  select * into r from public.calls where id = p_call for update;
  if r.id is null or not private.is_member(r.conversation_id) then raise exception 'Appel introuvable' using errcode = 'P0002'; end if;
  if r.ended_at is not null then raise exception 'Cet appel est terminé' using errcode = '22023'; end if;
  insert into public.call_people (call_id, user_id, joined_at, seen_at) values (p_call, me, now(), now())
    on conflict (call_id, user_id) do update set joined_at = coalesce(public.call_people.joined_at, now()), seen_at = now(), left_at = null, declined_at = null;
  if r.answered_at is null and me is distinct from r.started_by then update public.calls set answered_at = now() where id = p_call; end if;
end $$;

-- Signe de vie régulier ; répond « faux » si l'appel est fini.
create function public.ping_call(p_call uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.call_people p set seen_at = now() from public.calls c
    where p.call_id = p_call and p.user_id = private.uid() and p.left_at is null and c.id = p.call_id and c.ended_at is null;
  return found;
end $$;

-- Raccrocher ou refuser. À deux, cela termine l'appel ; en groupe, il continue tant qu'il reste quelqu'un.
create function public.leave_call(p_call uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); r public.calls; k text;
begin
  select * into r from public.calls where id = p_call for update;
  if r.id is null or not private.is_member(r.conversation_id) or r.ended_at is not null then return; end if;
  insert into public.call_people (call_id, user_id, declined_at) values (p_call, me, now())
    on conflict (call_id, user_id) do update set left_at = coalesce(public.call_people.left_at, now());
  select kind into k from public.conversations where id = r.conversation_id;
  if k = 'direct' or not exists (select 1 from public.call_people where call_id = p_call and joined_at is not null and left_at is null) then
    update public.calls set ended_at = now() where id = p_call;
  end if;
end $$;

create function public.my_calls()
returns table (id uuid, conversation_id uuid, video boolean, started_by uuid, created_at timestamptz, answered_at timestamptz, ended_at timestamptz, age int, joined boolean, declined boolean, live bigint)
language sql stable security invoker set search_path = '' as $$
  select c.id, c.conversation_id, c.video, c.started_by, c.created_at, c.answered_at, c.ended_at, extract(epoch from now() - c.created_at)::int,
    coalesce(p.joined_at is not null, false), coalesce(p.declined_at is not null, false),
    (select count(*) from public.call_people x where x.call_id = c.id and x.joined_at is not null and x.left_at is null and x.seen_at > now() - interval '75 seconds')
  from public.members m join public.calls c on c.conversation_id = m.conversation_id and c.created_at >= m.joined_at
  left join public.call_people p on p.call_id = c.id and p.user_id = m.user_id
  where m.user_id = (select auth.uid()) order by c.created_at desc limit 60;
$$;

create function private.on_call() returns trigger language plpgsql security definer set search_path = '' as $$
declare c uuid;
begin
  if tg_table_name = 'calls' then c := new.conversation_id; else select conversation_id into c from public.calls where id = new.call_id; end if;
  perform private.notify_members(c, 'call', jsonb_build_object('conversation_id', c));
  return null;
end $$;
create trigger break_call after insert or update of answered_at, ended_at on public.calls for each row execute function private.on_call();
create trigger break_call_people after insert or update of left_at on public.call_people for each row execute function private.on_call();

revoke execute on function private.close_stale_calls(uuid), private.on_call() from public, anon, authenticated;
revoke execute on function public.start_call(uuid, boolean), public.join_call(uuid), public.ping_call(uuid), public.leave_call(uuid), public.my_calls() from public, anon;
grant execute on function public.start_call(uuid, boolean), public.join_call(uuid), public.ping_call(uuid), public.leave_call(uuid), public.my_calls() to authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('break-appels', '* * * * *', 'select private.close_stale_calls()');
  end if;
end $$;
