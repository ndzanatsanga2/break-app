-- Break : terminer un envoi alors que l'application est fermée. Appelée par la fonction « fichiers » après vérification du ticket.
create function public.finish_upload(p_user uuid, p_kind text, p_path text, p_row jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare place uuid := split_part(p_path, '/', 1)::uuid;
begin
  if p_row ->> 'file_path' is distinct from p_path or split_part(p_path, '/', 2) <> p_user::text then raise exception 'Fichier refusé' using errcode = '22023'; end if;
  if p_kind = 'chat' then
    if not private.can_write_as(p_user, place) then raise exception 'Envoi refusé' using errcode = '22023'; end if;
    insert into public.messages (id, conversation_id, sender_id, body, reply_to, file_path, file_name, file_type, file_size, file_w, file_h, file_ms, file_wave, file_r2)
      select r.id, place, p_user, r.body, r.reply_to, p_path, r.file_name, r.file_type, r.file_size, r.file_w, r.file_h, r.file_ms, r.file_wave, true from jsonb_populate_record(null::public.messages, p_row) r on conflict (id) do nothing;
  elsif p_kind = 'chan' then
    if not private.active(p_user) or not exists (select 1 from public.channels where id = place and owner_id = p_user) then raise exception 'Envoi refusé' using errcode = '22023'; end if;
    insert into public.posts (id, channel_id, body, file_path, file_name, file_type, file_size, file_w, file_h)
      select r.id, place, r.body, p_path, r.file_name, r.file_type, r.file_size, r.file_w, r.file_h from jsonb_populate_record(null::public.posts, p_row) r on conflict (id) do nothing;
  elsif p_kind = 'status' then
    if place <> p_user or not private.active(p_user) then raise exception 'Envoi refusé' using errcode = '22023'; end if;
    insert into public.statuses (id, user_id, body, file_path, file_name, file_type, file_size, file_w, file_h)
      select r.id, p_user, r.body, p_path, r.file_name, r.file_type, r.file_size, r.file_w, r.file_h from jsonb_populate_record(null::public.statuses, p_row) r on conflict (id) do nothing;
  else raise exception 'Envoi inconnu' using errcode = '22023'; end if;
end $$;
create function public.upload_size(p_user uuid, p_path text) returns bigint
language sql stable security definer set search_path = '' as $$ select size from public.uploads where path = p_path and user_id = p_user and ended_at is null; $$;
revoke execute on function public.finish_upload(uuid, text, text, jsonb), public.upload_size(uuid, text) from public, anon, authenticated;
grant execute on function public.finish_upload(uuid, text, text, jsonb), public.upload_size(uuid, text) to service_role;
