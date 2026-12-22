-- Break : répondre ou marquer comme lu depuis une notification.
drop function public.push_targets(text, uuid);
create function public.push_targets(p_kind text, p_id uuid)
returns table (endpoint text, p256dh text, auth text, title text, body text, tag text, url text, icon text, user_id uuid, conversation_id uuid)
language sql stable security definer set search_path = '' as $$
  select s.endpoint, s.p256dh, s.auth, case when c.kind = 'group' then c.name else p.name end,
    case when c.kind = 'group' then split_part(p.name, ' ', 1) else '' end || case when s.show_text then case when c.kind = 'group' then ' : ' else '' end
      || left(coalesce(m.body, case when m.file_type like 'image/%' then 'Photo' when m.file_type like 'video/%' then 'Vidéo' else m.file_name end), 180) else '' end,
    'm:' || c.id, '/?m=' || c.id, case when c.kind = 'group' then c.avatar_url else p.avatar_url end, b.user_id, c.id
  from public.messages m join public.conversations c on c.id = m.conversation_id join public.profiles p on p.id = m.sender_id
  join public.members b on b.conversation_id = c.id and b.user_id <> m.sender_id and not b.muted join public.push_subs s on s.user_id = b.user_id
  where p_kind = 'message' and m.id = p_id and m.deleted_at is null
  union all
  select s.endpoint, s.p256dh, s.auth, case when c.kind = 'group' then c.name else p.name end,
    case when p_kind = 'missed' then 'Appel manqué' when a.video then 'Appel vidéo entrant' else 'Appel audio entrant' end, 'a:' || a.id, '/?m=' || c.id,
    case when c.kind = 'group' then c.avatar_url else p.avatar_url end, b.user_id, c.id
  from public.calls a join public.conversations c on c.id = a.conversation_id join public.profiles p on p.id = a.started_by
  join public.members b on b.conversation_id = c.id and b.user_id <> a.started_by and not b.muted join public.push_subs s on s.user_id = b.user_id
  where a.id = p_id and ((p_kind = 'call' and a.ended_at is null) or (p_kind = 'missed' and a.ended_at is not null))
    and not exists (select 1 from public.call_people x where x.call_id = a.id and x.user_id = b.user_id and (x.joined_at is not null or x.declined_at is not null));
$$;

-- Appelée par la fonction « notifier » une fois le jeton de la notification vérifié. Sans texte : marque seulement comme lu.
create function public.answer_push(p_user uuid, p_conversation uuid, p_message uuid default null, p_body text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.members set last_read_at = now() where conversation_id = p_conversation and user_id = p_user;
  if not found then raise exception 'Vous ne faites plus partie de cette discussion' using errcode = '22023'; end if;
  if nullif(btrim(p_body), '') is not null then
    insert into public.messages (id, conversation_id, sender_id, body) values (p_message, p_conversation, p_user, btrim(p_body)) on conflict (id) do nothing;
  end if;
end $$;
revoke execute on function public.push_targets(text, uuid), public.answer_push(uuid, uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.push_targets(text, uuid), public.answer_push(uuid, uuid, uuid, text) to service_role;
