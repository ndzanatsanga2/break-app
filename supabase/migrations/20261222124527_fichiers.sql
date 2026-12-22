-- Break, étape 3 : photos, vidéos et fichiers dans les messages.
-- Stockage privé. Chemin : <discussion>/<expéditeur>/<fichier>.<ext> ; l'aperçu d'une vidéo ajoute « .jpg ».

alter table public.messages
  add column file_path text,
  add column file_name text check (char_length(file_name) between 1 and 255),
  add column file_type text check (file_type ~ '^[a-z0-9.+-]+/[a-z0-9.+-]+$' and char_length(file_type) <= 120),
  add column file_size bigint check (file_size > 0),
  add column file_w int check (file_w between 1 and 100000),
  add column file_h int check (file_h between 1 and 100000),
  add constraint messages_file_complet check ((file_path is null) = (file_name is null) and (file_path is null) = (file_type is null) and (file_path is null) = (file_size is null)),
  -- On ne joint que son propre fichier, déposé dans la même discussion.
  add constraint messages_file_path check (file_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}(\.[a-z0-9]{1,8})?$' and file_path like conversation_id || '/' || sender_id || '/%'),
  drop constraint messages_check,
  add constraint messages_contenu check (body is not null or file_path is not null or deleted_at is not null);
grant insert (file_path, file_name, file_type, file_size, file_w, file_h) on public.messages to authenticated;

create or replace function public.delete_message(p_message uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.messages set body = null, file_path = null, file_name = null, file_type = null, file_size = null, file_w = null, file_h = null, deleted_at = now()
    where id = p_message and sender_id = private.uid() and deleted_at is null;
  if not found then raise exception 'Message introuvable' using errcode = 'P0002'; end if;
  delete from public.reactions where message_id = p_message;
end $$;

drop function public.my_conversations();
create function public.my_conversations()
returns table (id uuid, kind text, name text, avatar_url text, muted boolean, last_message_at timestamptz,
               last_body text, last_file_type text, last_file_name text, last_sender uuid, last_deleted boolean, unread bigint)
language sql stable security invoker set search_path = '' as $$
  select c.id, c.kind, c.name, c.avatar_url, m.muted, c.last_message_at, l.body, l.file_type, l.file_name, l.sender_id, l.deleted_at is not null,
    (select count(*) from public.messages x where x.conversation_id = c.id and x.created_at > m.last_read_at and x.sender_id is distinct from m.user_id and x.deleted_at is null)
  from public.members m join public.conversations c on c.id = m.conversation_id
  left join lateral (select * from public.messages x where x.conversation_id = c.id order by x.created_at desc limit 1) l on true
  where m.user_id = (select auth.uid()) order by c.last_message_at desc;
$$;
revoke execute on function public.my_conversations() from public, anon;
grant execute on function public.my_conversations() to authenticated;

-- 50 Mo par fichier : maximum de l'offre gratuite de Supabase.
insert into storage.buckets (id, name, public, file_size_limit) values ('fichiers', 'fichiers', false, 52428800);

-- Le chemin désigne-t-il une discussion dont je suis membre ? (« mine » : et mon propre dossier)
create function private.file_allowed(n text, mine boolean) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  if n !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f-]{36}/[0-9a-f-]{36}(\.[a-z0-9]{1,8}){0,2}$' then return false; end if;
  if mine and split_part(n, '/', 2) is distinct from auth.uid()::text then return false; end if;
  return private.is_member(split_part(n, '/', 1)::uuid);
end $$;
revoke execute on function private.file_allowed(text, boolean) from public, anon;
grant execute on function private.file_allowed(text, boolean) to authenticated;

create policy "break voir les fichiers" on storage.objects for select to authenticated using (bucket_id = 'fichiers' and private.file_allowed(name, false));
create policy "break deposer un fichier" on storage.objects for insert to authenticated with check (bucket_id = 'fichiers' and private.file_allowed(name, true));
create policy "break retirer mon fichier" on storage.objects for delete to authenticated using (bucket_id = 'fichiers' and private.file_allowed(name, true));
