-- Rappeler juste après une coupure : un appel où il ne reste que moi est clos, pour que l'autre sonne de nouveau.
create or replace function public.start_call(p_conversation uuid, p_video boolean) returns uuid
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
  update public.calls x set ended_at = now() where x.conversation_id = p_conversation and x.ended_at is null
    and not exists (select 1 from public.call_people p where p.call_id = x.id and p.user_id <> me and p.joined_at is not null and p.left_at is null and p.seen_at > now() - interval '75 seconds');
  select id into c from public.calls where conversation_id = p_conversation and ended_at is null;
  if c is null then
    if (select count(*) from public.calls where started_by = me and created_at > now() - interval '1 hour') >= 40 then raise exception 'Trop d’appels, patientez un peu' using errcode = '22023'; end if;
    insert into public.calls (conversation_id, started_by, video) values (p_conversation, me, coalesce(p_video, false)) returning id into c;
    insert into public.call_people (call_id, user_id, joined_at, seen_at) values (c, me, now(), now());
  else perform public.join_call(c); end if;
  return c;
end $$;
