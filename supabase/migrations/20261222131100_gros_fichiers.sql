-- Break, étape 3 : gros fichiers sur Cloudflare R2, avec des plafonds pour maîtriser le coût.
alter table public.messages add column file_r2 boolean not null default false;
grant insert (file_r2) on public.messages to authenticated;

create table public.uploads (
  path text primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  size bigint not null check (size > 0),
  type text not null check (type ~ '^[a-z0-9.+-]+/[a-z0-9.+-]+$' and char_length(type) <= 120),
  created_at timestamptz not null default now(),
  ended_at timestamptz              -- fichier retiré ou envoi annulé
);
create index on public.uploads (user_id, created_at);
alter table public.uploads enable row level security;
revoke all on public.uploads from anon, authenticated;
grant select on public.uploads to authenticated;
create policy "voir mes envois" on public.uploads for select to authenticated using (user_id = (select auth.uid()));

-- Plafonds : 5 Go par fichier, 20 Go par personne et par jour, 100 Go en tout.
create function public.start_upload(p_path text, p_size bigint, p_type text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); gb constant bigint := 1073741824;
begin
  if not private.file_allowed(p_path, true) then raise exception 'Fichier refusé' using errcode = '42501'; end if;
  if p_size is null or p_size < 1 or p_size > 5 * gb then raise exception 'La limite est de 5 Go par fichier' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtext('break_uploads'));
  if exists (select 1 from public.uploads where path = p_path and user_id = me and size = p_size and ended_at is null) then return; end if;  -- reprise
  if (select coalesce(sum(size), 0) from public.uploads where user_id = me and created_at > now() - interval '1 day') + p_size > 20 * gb then
    raise exception 'Vous avez atteint la limite de 20 Go par jour' using errcode = '22023'; end if;
  if (select coalesce(sum(size), 0) from public.uploads where ended_at is null) + p_size > 100 * gb then
    raise exception 'Le stockage de Break est plein' using errcode = '22023'; end if;
  insert into public.uploads (path, user_id, size, type) values (p_path, me, p_size, p_type);
end $$;
create function public.end_upload(p_path text) returns void
language sql security definer set search_path = '' as $$
  update public.uploads set ended_at = now() where path = p_path and user_id = private.uid() and ended_at is null;
$$;
revoke execute on function public.start_upload(text, bigint, text), public.end_upload(text) from public, anon;
grant execute on function public.start_upload(text, bigint, text), public.end_upload(text) to authenticated;
