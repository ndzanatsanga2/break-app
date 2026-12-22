-- Break : notifications quand l'application est fermée (messages et appels).
create table public.push_subs (
  endpoint text primary key
    -- Seulement les services de notification des navigateurs : le serveur n'écrira jamais ailleurs.
    check (char_length(endpoint) <= 1000 and endpoint ~ '^https://(fcm\.googleapis\.com|[a-z0-9.-]+\.push\.services\.mozilla\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)/'),
  user_id uuid not null references public.profiles (id) on delete cascade,
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{80,100}=?$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{16,32}={0,2}$'),
  created_at timestamptz not null default now()
);
create index on public.push_subs (user_id);
alter table public.push_subs enable row level security;
revoke all on public.push_subs from anon, authenticated;

-- Clés de signature, créées par la fonction serveur à sa première utilisation, et jeton entre la base et elle.
create table private.push_config (
  one boolean primary key default true check (one),
  public_key text, private_key text,
  hook text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
);
alter table private.push_config enable row level security;
revoke all on private.push_config from public, anon, authenticated;
insert into private.push_config default values;

create function public.push_config(p_public text default null, p_private text default null)
returns table (public_key text, private_key text, hook text)
language plpgsql security definer set search_path = '' as $$
begin
  if p_public is not null and p_private is not null then
    update private.push_config c set public_key = p_public, private_key = p_private where c.public_key is null;
  end if;
  return query select c.public_key, c.private_key, c.hook from private.push_config c;
end $$;

-- Un appareil appartient au dernier compte qui s'y est connecté.
create function public.save_push(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid();
begin
  insert into public.push_subs (endpoint, user_id, p256dh, auth) values (p_endpoint, me, p_p256dh, p_auth)
    on conflict (endpoint) do update set user_id = me, p256dh = excluded.p256dh, auth = excluded.auth, created_at = now();
  delete from public.push_subs where user_id = me and endpoint not in (select s.endpoint from public.push_subs s where s.user_id = me order by s.created_at desc limit 10);
end $$;
create function public.drop_push(p_endpoint text) returns void
language sql security definer set search_path = '' as $$ delete from public.push_subs where endpoint = p_endpoint and user_id = private.uid(); $$;
create function public.forget_push(p_endpoints text[]) returns void
language sql security definer set search_path = '' as $$ delete from public.push_subs where endpoint = any (p_endpoints); $$;

-- Qui prévenir, et avec quel texte.
create function public.push_targets(p_kind text, p_id uuid)
returns table (endpoint text, p256dh text, auth text, title text, body text, tag text, url text)
language sql stable security definer set search_path = '' as $$
  select s.endpoint, s.p256dh, s.auth, case when c.kind = 'group' then c.name else p.name end,
    case when c.kind = 'group' then split_part(p.name, ' ', 1) || ' : ' else '' end
      || left(coalesce(m.body, case when m.file_type like 'image/%' then 'Photo' when m.file_type like 'video/%' then 'Vidéo' else m.file_name end), 180),
    'm:' || c.id, '/?m=' || c.id
  from public.messages m join public.conversations c on c.id = m.conversation_id join public.profiles p on p.id = m.sender_id
  join public.members b on b.conversation_id = c.id and b.user_id <> m.sender_id and not b.muted join public.push_subs s on s.user_id = b.user_id
  where p_kind = 'message' and m.id = p_id and m.deleted_at is null
  union all
  select s.endpoint, s.p256dh, s.auth, case when c.kind = 'group' then c.name else p.name end,
    case when p_kind = 'missed' then 'Appel manqué' when a.video then 'Appel vidéo entrant' else 'Appel audio entrant' end, 'a:' || a.id, '/?m=' || c.id
  from public.calls a join public.conversations c on c.id = a.conversation_id join public.profiles p on p.id = a.started_by
  join public.members b on b.conversation_id = c.id and b.user_id <> a.started_by and not b.muted join public.push_subs s on s.user_id = b.user_id
  where a.id = p_id and ((p_kind = 'call' and a.ended_at is null) or (p_kind = 'missed' and a.ended_at is not null))
    and not exists (select 1 from public.call_people x where x.call_id = a.id and x.user_id = b.user_id and (x.joined_at is not null or x.declined_at is not null));
$$;

create function private.push(p_kind text, p_id uuid, p_conversation uuid, p_from uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if to_regnamespace('net') is null or not exists (select 1 from public.members m join public.push_subs s on s.user_id = m.user_id
    where m.conversation_id = p_conversation and m.user_id is distinct from p_from and not m.muted) then return; end if;
  execute 'select net.http_post(url := $1, body := $2, headers := $3)' using 'https://ocqsblbvbaaxxorghhtp.supabase.co/functions/v1/notifier',
    jsonb_build_object('kind', p_kind, 'id', p_id), jsonb_build_object('Content-Type', 'application/json', 'x-hook', (select hook from private.push_config));
exception when others then raise warning 'notification: %', sqlerrm;  -- un message part toujours, même sans notification
end $$;
create function private.on_push() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'messages' then perform private.push('message', new.id, new.conversation_id, new.sender_id);
  elsif tg_op = 'INSERT' then perform private.push('call', new.id, new.conversation_id, new.started_by);
  elsif old.ended_at is null and new.ended_at is not null then perform private.push('missed', new.id, new.conversation_id, new.started_by); end if;
  return null;
end $$;
create trigger break_push after insert on public.messages for each row execute function private.on_push();
create trigger break_push after insert or update of ended_at on public.calls for each row execute function private.on_push();

revoke execute on function private.push(text, uuid, uuid, uuid), private.on_push() from public, anon, authenticated;
revoke execute on function public.push_config(text, text), public.forget_push(text[]), public.push_targets(text, uuid) from public, anon, authenticated;
grant execute on function public.push_config(text, text), public.forget_push(text[]), public.push_targets(text, uuid) to service_role;
revoke execute on function public.save_push(text, text, text), public.drop_push(text) from public, anon;
grant execute on function public.save_push(text, text, text), public.drop_push(text) to authenticated;
