-- Break : les moments deviennent un fil public de photos et de vidéos courtes, plein écran.
-- Choix du 2026-12-30 : visibles de tous les membres actifs, anciens moments compris ; jamais entre deux personnes dont l'une a bloqué l'autre.
create or replace function private.sees(u uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select u = auth.uid() or (u is not null and private.active(u) and not private.blocked(u, auth.uid()));
$$;

-- Une vidéo (60 secondes, 50 Mo au plus) et son image d'aperçu, ou des photos, ou du texte.
alter table public.moments add column video text, add column poster text,
  drop constraint moments_check, add constraint moments_check check (char_length(btrim(coalesce(body, ''))) > 0 or cardinality(photos) > 0 or video is not null),
  add constraint moments_video_check check ((video is null) = (poster is null) and (video is null or cardinality(photos) = 0));
grant insert (video, poster) on public.moments to authenticated;
create or replace function private.on_moment() returns trigger language plpgsql security definer set search_path = '' as $$
declare d text := '^' || new.user_id || '/' || new.id || '/[0-9a-f-]{36}';
begin
  if exists (select 1 from unnest(new.photos) p where p is null or p !~ (d || '\.jpg$')) or new.video !~ (d || '\.(mp4|webm|mov)$') or new.poster !~ (d || '\.jpg$')
  then raise exception 'Fichier refusé' using errcode = '22023'; end if;
  new.created_at := now(); return new;
end $$;

update storage.buckets set file_size_limit = 52428800, allowed_mime_types = array['image/jpeg', 'video/mp4', 'video/webm', 'video/quicktime'] where id = 'moments';
create or replace function private.moment_file(n text, up boolean) returns boolean language plpgsql stable security definer set search_path = '' as $$
declare a uuid; m uuid;
begin
  if n !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f-]{36}\.(jpg|mp4|webm|mov)$' then return false; end if;
  a := split_part(n, '/', 1)::uuid; m := split_part(n, '/', 2)::uuid;
  if up then return a = auth.uid() and private.active(a) and not exists (select 1 from public.moments where id = m); end if;
  return exists (select 1 from public.moments x where x.id = m and x.user_id = a and (n = any (x.photos) or n = x.video or n = x.poster) and private.sees(a));
end $$;
