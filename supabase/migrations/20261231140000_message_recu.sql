-- « Reçu » : l'appareil du destinataire a eu le message, sans que la personne l'ait encore lu. Un trait : envoyé ; deux traits : reçu ; deux traits colorés : lu.
alter table public.members add column received_at timestamptz not null default now();
update public.members set received_at = last_read_at;

-- Appelée par l'application quand elle s'ouvre ou reçoit un message. N'écrit que là où un message d'un autre attend.
create function public.mark_received() returns void language sql security definer set search_path = '' as $$
  update public.members m set received_at = now() where m.user_id = private.uid()
    and exists (select 1 from public.messages x where x.conversation_id = m.conversation_id and x.created_at > greatest(m.received_at, m.last_read_at) and x.sender_id is distinct from m.user_id);
$$;
revoke execute on function public.mark_received() from public, anon; grant execute on function public.mark_received() to authenticated;

create or replace function private.on_member() returns trigger language plpgsql security definer set search_path = '' as $$
declare r public.members := coalesce(new, old);
begin
  perform private.notify_members(r.conversation_id, 'members', jsonb_build_object('conversation_id', r.conversation_id)
    || case when tg_op = 'UPDATE' and new.role = old.role then jsonb_build_object('read', r.user_id, 'at', r.last_read_at, 'got', r.received_at) else '{}'::jsonb end);
  if tg_op = 'DELETE' then perform realtime.send(jsonb_build_object('conversation_id', r.conversation_id), 'members', 'user:' || r.user_id, true); end if;
  return null;
end $$;
drop trigger break_member on public.members;
create trigger break_member after insert or delete or update of last_read_at, received_at, role on public.members for each row execute function private.on_member();
