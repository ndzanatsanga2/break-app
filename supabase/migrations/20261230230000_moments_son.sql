-- Moments : un son choisi par l'auteur (à la place du son d'origine) et un sous-titre affiché sur la photo ou la vidéo.
alter table public.moments add column audio text, add column subtitle text check (char_length(btrim(subtitle)) between 1 and 150),
  add constraint moments_audio_check check (audio is null or video is not null or cardinality(photos) > 0);
grant insert (audio, subtitle) on public.moments to authenticated;

create or replace function private.on_moment() returns trigger language plpgsql security definer set search_path = '' as $$
declare d text := '^' || new.user_id || '/' || new.id || '/[0-9a-f-]{36}';
begin
  if exists (select 1 from unnest(new.photos) p where p is null or p !~ (d || '\.jpg$')) or new.video !~ (d || '\.(mp4|webm|mov)$') or new.poster !~ (d || '\.jpg$')
    or new.audio !~ (d || '\.(mp3|m4a|aac|ogg|wav|weba)$')
  then raise exception 'Fichier refusé' using errcode = '22023'; end if;
  new.created_at := now(); return new;
end $$;

update storage.buckets set allowed_mime_types = array['image/jpeg', 'video/mp4', 'video/webm', 'video/quicktime',
  'audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/aac', 'audio/ogg', 'audio/wav', 'audio/x-wav', 'audio/webm'] where id = 'moments';

create or replace function private.moment_file(n text, up boolean) returns boolean language plpgsql stable security definer set search_path = '' as $$
declare a uuid; m uuid;
begin
  if n !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f-]{36}\.(jpg|mp4|webm|mov|mp3|m4a|aac|ogg|wav|weba)$' then return false; end if;
  a := split_part(n, '/', 1)::uuid; m := split_part(n, '/', 2)::uuid;
  if up then return a = auth.uid() and private.active(a) and not exists (select 1 from public.moments where id = m); end if;
  return exists (select 1 from public.moments x where x.id = m and x.user_id = a and (n = any (x.photos) or n = x.video or n = x.poster or n = x.audio) and private.sees(a));
end $$;
