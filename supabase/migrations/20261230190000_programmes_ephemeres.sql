-- Messages éphémères et messages programmés.

-- Éphémères : une durée par discussion ; chaque message reçoit sa date d'effacement à l'envoi, puis disparaît pour tous.
-- Ses fichiers, qu'aucun message ne cite plus, partent avec le ménage horaire.
alter table public.conversations add column ttl integer check (ttl in (3600, 86400, 604800, 7776000));
alter table public.messages add column expires_at timestamptz;
create index messages_expires on public.messages (expires_at) where expires_at is not null;

create function private.on_message_ttl() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.expires_at := (select now() + make_interval(secs => c.ttl) from public.conversations c where c.id = new.conversation_id and c.ttl is not null);
  return new;
end $$;
create trigger break_message_ttl before insert on public.messages for each row execute function private.on_message_ttl();

create function public.set_ttl(p_conversation uuid, p_ttl integer) returns void
language plpgsql security definer set search_path = '' as $$
declare k text;
begin
  perform private.uid();
  select kind into k from public.conversations where id = p_conversation for update;
  if not found or not private.is_member(p_conversation) then raise exception 'Discussion introuvable' using errcode = 'P0002'; end if;
  if not private.active(auth.uid()) then raise exception 'Compte suspendu' using errcode = '42501'; end if;
  if k = 'group' and not private.is_admin(p_conversation) then raise exception 'Réservé aux administrateurs' using errcode = '42501'; end if;
  update public.conversations set ttl = p_ttl where id = p_conversation;
end $$;

-- Programmés : chiffrés sur l'appareil au moment de les programmer (comme un message ordinaire), publiés à l'heure dite
-- si l'expéditeur peut toujours écrire dans la discussion. Seul l'expéditeur les voit avant.
create table public.scheduled_messages (
  id uuid primary key,                                    -- numéro du futur message : le chiffrement y est lié
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  body text check (char_length(body) between 1 and 8000),
  enc text check (char_length(enc) <= 45000 and enc ~ '^[A-Za-z0-9_-]+$'),
  ek uuid references public.conv_epochs (id) on delete cascade,
  send_at timestamptz not null,
  created_at timestamptz not null default now(),
  check ((enc is null) = (ek is null) and (body is null) <> (enc is null))
);
create index scheduled_due on public.scheduled_messages (send_at);
alter table public.scheduled_messages enable row level security;
revoke all on public.scheduled_messages from anon, authenticated;
grant select, delete on public.scheduled_messages to authenticated;
grant insert (id, conversation_id, sender_id, body, enc, ek, send_at) on public.scheduled_messages to authenticated;
create policy "voir mes messages programmés" on public.scheduled_messages for select to authenticated using (sender_id = (select auth.uid()));
create policy "programmer un message" on public.scheduled_messages for insert to authenticated with check (
  sender_id = (select auth.uid()) and private.can_write(conversation_id)
  and send_at > now() + interval '1 minute' and send_at < now() + interval '31 days');
create function private.on_schedule() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.scheduled_messages where sender_id = new.sender_id) >= 50 then
    raise exception 'Pas plus de 50 messages programmés' using errcode = '22023'; end if;
  return new;
end $$;
create trigger break_schedule before insert on public.scheduled_messages for each row execute function private.on_schedule();
create policy "annuler mon message programmé" on public.scheduled_messages for delete to authenticated using (sender_id = (select auth.uid()));

-- Chaque minute : publier les messages programmés arrivés à l'heure, effacer les messages éphémères expirés.
create function private.tick_messages() returns void language plpgsql security definer set search_path = '' as $$
declare s public.scheduled_messages;
begin
  for s in select * from public.scheduled_messages where send_at <= now() order by send_at limit 200 for update skip locked loop
    begin
      if private.can_write_as(s.sender_id, s.conversation_id) then
        insert into public.messages (id, conversation_id, sender_id, body, enc, ek) values (s.id, s.conversation_id, s.sender_id, s.body, s.enc, s.ek);
      end if;
    exception when others then null;  -- discussion devenue chiffrée, clé retirée… : le message n'est pas publié
    end;
    delete from public.scheduled_messages where id = s.id;
  end loop;
  delete from public.messages where expires_at < now();
end $$;
do $$ begin if exists (select 1 from pg_extension where extname = 'pg_cron') then perform cron.schedule('break-messages', '* * * * *', 'select private.tick_messages()'); end if; end $$;

revoke execute on function public.set_ttl(uuid, integer), private.tick_messages(), private.on_message_ttl(), private.on_schedule() from public, anon, authenticated;
grant execute on function public.set_ttl(uuid, integer) to authenticated;
