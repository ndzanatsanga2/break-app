-- Break : profil complet (photo, présentation) et notifications avec le nom seul.
alter table public.profiles add column about text check (char_length(btrim(about)) between 1 and 140);
grant update (about) on public.profiles to authenticated;

-- Photos de profil : adresse publique mais impossible à deviner, 1 Mo au plus.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('avatars', 'avatars', true, 1048576, array['image/jpeg']);
create policy "break voir mes photos de profil" on storage.objects for select to authenticated using (bucket_id = 'avatars' and split_part(name, '/', 1) = (select auth.uid())::text);
create policy "break deposer ma photo de profil" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and split_part(name, '/', 1) = (select auth.uid())::text and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.jpg$');
create policy "break retirer ma photo de profil" on storage.objects for delete to authenticated using (bucket_id = 'avatars' and split_part(name, '/', 1) = (select auth.uid())::text);

create function private.on_profile() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- Seulement sa propre photo déposée ici, ou celle de son compte Google : une autre adresse permettrait de pister ceux qui l'affichent.
  if new.avatar_url is distinct from old.avatar_url and new.avatar_url is not null
    and new.avatar_url !~ ('^https://ocqsblbvbaaxxorghhtp\.supabase\.co/storage/v1/object/public/avatars/' || new.id || '/[0-9a-f-]{36}\.jpg$')
    and not exists (select 1 from auth.users u where u.id = new.id and u.raw_user_meta_data ->> 'avatar_url' = new.avatar_url)
  then raise exception 'Photo refusée' using errcode = '22023'; end if;
  return new;
end $$;
create trigger break_profile before update of avatar_url on public.profiles for each row execute function private.on_profile();
create function private.on_profile_changed() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (new.name, new.handle, new.avatar_url, new.about) is distinct from (old.name, old.handle, old.avatar_url, old.about) then
    perform realtime.send('{}'::jsonb, 'members', 'user:' || x.user_id, true)
      from (select distinct b.user_id from public.members a join public.members b using (conversation_id) where a.user_id = new.id limit 1000) x;
  end if;
  return null;
end $$;
create trigger break_profile_changed after update on public.profiles for each row execute function private.on_profile_changed();
revoke execute on function private.on_profile(), private.on_profile_changed() from public, anon, authenticated;

-- Même précaution pour les groupes, dont la photo n'est pas encore réglable.
revoke update (avatar_url) on public.conversations from authenticated;

-- Chaque appareil choisit : le nom seul (par défaut) ou aussi le texte du message.
alter table public.push_subs add column show_text boolean not null default false;
drop function public.save_push(text, text, text);
create function public.save_push(p_endpoint text, p_p256dh text, p_auth text, p_text boolean default null) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid();
begin
  insert into public.push_subs as s (endpoint, user_id, p256dh, auth, show_text) values (p_endpoint, me, p_p256dh, p_auth, coalesce(p_text, false))
    on conflict (endpoint) do update set show_text = coalesce(p_text, s.user_id = me and s.show_text), user_id = me, p256dh = excluded.p256dh, auth = excluded.auth, created_at = now();
  delete from public.push_subs where user_id = me and endpoint not in (select s.endpoint from public.push_subs s where s.user_id = me order by s.created_at desc limit 10);
end $$;
revoke execute on function public.save_push(text, text, text, boolean) from public, anon;
grant execute on function public.save_push(text, text, text, boolean) to authenticated;

drop function public.push_targets(text, uuid);
create function public.push_targets(p_kind text, p_id uuid)
returns table (endpoint text, p256dh text, auth text, title text, body text, tag text, url text, icon text)
language sql stable security definer set search_path = '' as $$
  select s.endpoint, s.p256dh, s.auth, case when c.kind = 'group' then c.name else p.name end,
    case when c.kind = 'group' then split_part(p.name, ' ', 1) else '' end || case when s.show_text then case when c.kind = 'group' then ' : ' else '' end
      || left(coalesce(m.body, case when m.file_type like 'image/%' then 'Photo' when m.file_type like 'video/%' then 'Vidéo' else m.file_name end), 180) else '' end,
    'm:' || c.id, '/?m=' || c.id, case when c.kind = 'group' then c.avatar_url else p.avatar_url end
  from public.messages m join public.conversations c on c.id = m.conversation_id join public.profiles p on p.id = m.sender_id
  join public.members b on b.conversation_id = c.id and b.user_id <> m.sender_id and not b.muted join public.push_subs s on s.user_id = b.user_id
  where p_kind = 'message' and m.id = p_id and m.deleted_at is null
  union all
  select s.endpoint, s.p256dh, s.auth, case when c.kind = 'group' then c.name else p.name end,
    case when p_kind = 'missed' then 'Appel manqué' when a.video then 'Appel vidéo entrant' else 'Appel audio entrant' end, 'a:' || a.id, '/?m=' || c.id,
    case when c.kind = 'group' then c.avatar_url else p.avatar_url end
  from public.calls a join public.conversations c on c.id = a.conversation_id join public.profiles p on p.id = a.started_by
  join public.members b on b.conversation_id = c.id and b.user_id <> a.started_by and not b.muted join public.push_subs s on s.user_id = b.user_id
  where a.id = p_id and ((p_kind = 'call' and a.ended_at is null) or (p_kind = 'missed' and a.ended_at is not null))
    and not exists (select 1 from public.call_people x where x.call_id = a.id and x.user_id = b.user_id and (x.joined_at is not null or x.declined_at is not null));
$$;
revoke execute on function public.push_targets(text, uuid) from public, anon, authenticated;
grant execute on function public.push_targets(text, uuid) to service_role;
