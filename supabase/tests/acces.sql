-- Vérifie les accès : A et B discutent, C est extérieur.
\set ON_ERROR_STOP on
create function pg_temp.ok(b boolean, t text) returns void language plpgsql as $$ begin if b is not true then raise exception 'ECHEC : %', t; end if; raise notice 'ok : %', t; end $$;
create function pg_temp.refuse(q text, t text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then raise notice 'ok : % (%)', t, sqlstate; return; end;
  raise exception 'ECHEC, accepté à tort : %', t;
end $$;
grant usage on schema public to authenticated;
insert into auth.users values ('aaaaaaaa-0000-4000-8000-000000000001', '{"full_name":"Awa"}'), ('bbbbbbbb-0000-4000-8000-000000000002', '{"avatar_url":"javascript:x"}'), ('cccccccc-0000-4000-8000-000000000003', '{"name":"  "}');
select pg_temp.ok((select count(*) = 3 from public.profiles), 'un profil est créé pour chaque compte');
select pg_temp.ok((select avatar_url is null and name = 'Nouveau membre' from public.profiles where id::text like 'b%'), 'photo douteuse et nom vide corrigés');
\set A '''aaaaaaaa-0000-4000-8000-000000000001'''
\set B '''bbbbbbbb-0000-4000-8000-000000000002'''
\set C '''cccccccc-0000-4000-8000-000000000003'''
set role authenticated;
select set_config('test.uid', :A, false);
select pg_temp.ok((select count(*) = 1 from public.profiles), 'A ne voit pas les inconnus');
select pg_temp.ok((select count(*) = 1 from public.find_profile('@ubbbbbbbb00004000')), 'recherche par identifiant exact');
select public.start_direct(:B) as conv \gset
select set_config('test.conv', :'conv', false);
select pg_temp.ok(public.start_direct(:B) = :'conv'::uuid, 'une seule discussion par paire');
insert into public.messages (conversation_id, sender_id, body) values (:'conv', :A, 'Salut') returning id as msg \gset
select set_config('test.msg', :'msg', false);
select pg_temp.refuse(format('insert into public.messages (conversation_id, sender_id, body) values (%L, %L, ''x'')', :'conv', :B), 'écrire au nom d’un autre');
select pg_temp.refuse(format('insert into public.messages (conversation_id, sender_id, body, created_at) values (%L, %L, ''x'', ''2000-01-01'')', :'conv', :A), 'falsifier la date');
select pg_temp.refuse('update public.messages set body = ''x''', 'modifier un message');
select pg_temp.refuse('update public.members set role = ''admin''', 'se nommer administrateur');
select pg_temp.refuse('update public.members set last_read_at = now()', 'falsifier la lecture directement');
select pg_temp.refuse(format('insert into public.members values (%L, %L)', :'conv', :C), 'ajouter un membre sans fonction');
select pg_temp.refuse(format('select public.add_member(%L, %L)', :'conv', :C), 'ajouter quelqu’un à une discussion à deux');
select set_config('test.uid', :B, false);
select pg_temp.ok((select unread = 1 and last_body = 'Salut' from public.my_conversations()), 'B a un message non lu');
select public.mark_read(:'conv');
insert into public.reactions (message_id, user_id, emoji) values (:'msg', :B, '👍');
select pg_temp.refuse(format('select public.delete_message(%L)', :'msg'), 'supprimer le message d’un autre');
select pg_temp.ok((select unread = 0 from public.my_conversations()), 'B a tout lu');
select set_config('test.uid', :C, false);
select pg_temp.ok((select count(*) = 0 from public.messages) and (select count(*) = 0 from public.conversations) and (select count(*) = 0 from public.members) and (select count(*) = 0 from public.reactions), 'C ne voit rien');
select pg_temp.refuse(format('insert into public.messages (conversation_id, sender_id, body) values (%L, %L, ''x'')', :'conv', :C), 'C écrit chez les autres');
select pg_temp.refuse(format('insert into public.reactions (message_id, user_id, emoji) values (%L, %L, ''x'')', :'msg', :C), 'C réagit chez les autres');
select pg_temp.ok(not private.topic_allowed('conv:' || :'conv') and not private.topic_allowed('conv:n''importe') and not private.topic_allowed('user:' || :A), 'C n’écoute pas les autres');
select set_config('test.topic', 'user:' || :A, false);
select pg_temp.ok((select count(*) = 0 from realtime.messages), 'C ne reçoit pas les notifications de A');
select pg_temp.refuse('insert into realtime.messages (topic) values (''x'')', 'C diffuse sur le sujet de A');
select pg_temp.refuse('select private.on_new_user()', 'appeler une fonction interne');
select set_config('test.uid', :A, false);
select pg_temp.ok((select count(*) > 0 from realtime.messages), 'A reçoit ses notifications');
select public.create_group('Famille', array[:B]::uuid[]) as grp \gset
select pg_temp.refuse(format('select public.create_group(''  '', array[%L]::uuid[])', :B), 'groupe sans nom');
select pg_temp.refuse('select public.create_group(''x'', null)', 'groupe sans membre');
select pg_temp.refuse(format('insert into public.messages (conversation_id, sender_id, body, reply_to) values (%L, %L, ''x'', %L)', :'grp', :A, :'msg'), 'citer un message d’une autre discussion');
select public.add_member(:'grp', :C);
select set_config('test.uid', :B, false);
select pg_temp.refuse(format('select public.remove_member(%L, %L)', :'grp', :C), 'exclure sans être administrateur');
select set_config('test.uid', :A, false);
select public.remove_member(:'grp', :A);
select pg_temp.ok((select count(*) = 0 from public.conversations where id = :'grp'), 'A a quitté le groupe');
select public.delete_message(:'msg');
select pg_temp.ok((select body is null from public.messages where id = :'msg'), 'message supprimé, contenu effacé');
reset role;
select pg_temp.ok((select count(*) = 1 from public.members where conversation_id = :'grp' and role = 'admin'), 'le groupe garde un administrateur');
select pg_temp.ok((select count(*) = 0 from public.reactions), 'réactions effacées avec le message');
set role authenticated; select set_config('test.uid', '', false);
select pg_temp.refuse(format('select public.start_direct(%L)', :B), 'appel sans connexion');
reset role; set role anon;
select pg_temp.refuse('select * from public.profiles', 'visiteur lit les profils');
select pg_temp.refuse('select * from public.find_profile(''x'')', 'visiteur cherche un profil');
-- Fichiers : A et B discutent toujours, C est extérieur.
reset role; set role authenticated; select set_config('test.uid', :A, false);
select :'conv' || '/' || :A || '/dddddddd-0000-4000-8000-000000000004.jpg' as f \gset
insert into storage.objects values ('fichiers', :'f'), ('fichiers', :'f' || '.jpg');
insert into public.messages (conversation_id, sender_id, file_path, file_name, file_type, file_size) values (:'conv', :A, :'f', 'a.jpg', 'image/jpeg', 9) returning id as fm \gset
select pg_temp.ok((select last_file_type = 'image/jpeg' and last_body is null from public.my_conversations() where id = :'conv'), 'message avec fichier sans texte');
select pg_temp.refuse(format('insert into public.messages (conversation_id, sender_id) values (%L, %L)', :'conv', :A), 'message vide');
select pg_temp.refuse(format('insert into public.messages (conversation_id, sender_id, file_path) values (%L, %L, %L)', :'conv', :A, :'f'), 'fichier incomplet');
select pg_temp.refuse(format('insert into public.messages (conversation_id, sender_id, file_path, file_name, file_type, file_size) values (%L, %L, %L, ''a'', ''image/jpeg'', 9)', :'conv', :A, replace(:'f', '/' || :A, '/' || :B)), 'joindre le fichier d’un autre');
select pg_temp.refuse(format('insert into storage.objects values (''fichiers'', %L)', replace(:'f', '/' || :A, '/' || :B)), 'déposer dans le dossier d’un autre');
select pg_temp.refuse('insert into storage.objects values (''fichiers'', ''nimporte/quoi'')', 'chemin mal formé');
select set_config('test.uid', :B, false);
select pg_temp.ok((select count(*) = 2 from storage.objects), 'B voit le fichier de A');
delete from storage.objects;
select set_config('test.uid', :C, false);
select pg_temp.ok((select count(*) = 0 from storage.objects), 'C ne voit pas le fichier');
select pg_temp.refuse(format('insert into storage.objects values (''fichiers'', %L)', :'conv' || '/' || :C || '/dddddddd-0000-4000-8000-000000000004.jpg'), 'C dépose chez les autres');
reset role; select pg_temp.ok((select count(*) = 2 from storage.objects), 'B n’a pas pu effacer le fichier de A');
set role anon; select pg_temp.ok((select count(*) = 0 from storage.objects), 'un visiteur ne voit aucun fichier');
reset role; set role authenticated; select set_config('test.uid', :A, false);
delete from storage.objects; select public.delete_message(:'fm');
select pg_temp.ok((select file_path is null and file_name is null from public.messages where id = :'fm'), 'fichier détaché à la suppression');
reset role; select pg_temp.ok((select count(*) = 0 from storage.objects), 'A efface son fichier');
-- Gros fichiers : plafonds et accès.
set role authenticated; select set_config('test.uid', :A, false);
select public.start_upload(:'f', 3::bigint * 1073741824, 'video/mp4'); select public.start_upload(:'f', 3::bigint * 1073741824, 'video/mp4');
select pg_temp.ok((select count(*) = 1 from public.uploads), 'une reprise ne compte pas deux fois');
select pg_temp.refuse(format('select public.start_upload(%L, 5368709121, ''video/mp4'')', replace(:'f', 'dddddddd', 'dddddd00')), 'plus de 5 Go');
select pg_temp.refuse(format('select public.start_upload(%L, 1, ''video/mp4'')', replace(:'f', '/' || :A, '/' || :B)), 'envoyer dans le dossier d’un autre');
select pg_temp.refuse('insert into public.uploads values (''x'', auth.uid(), 1, ''a/b'')', 'contourner les plafonds');
select pg_temp.refuse('delete from public.uploads', 'effacer ses envois du compteur');
select public.start_upload(replace(:'f', 'dddddddd', 'dddddd0' || i), 5::bigint * 1073741824, 'video/mp4') from generate_series(1, 3) i;
select pg_temp.refuse(format('select public.start_upload(%L, 5368709120, ''video/mp4'')', replace(:'f', 'dddddddd', 'dddddd09')), 'plus de 20 Go par jour');
select public.end_upload(:'f');
select set_config('test.uid', :B, false);
select pg_temp.ok((select count(*) = 0 from public.uploads), 'B ne voit pas les envois de A');
reset role; set role anon;
select pg_temp.refuse(format('select public.start_upload(%L, 1, ''a/b'')', :'f'), 'visiteur envoie un fichier');
