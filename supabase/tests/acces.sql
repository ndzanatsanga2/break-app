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
-- Statuts : A et B ont une discussion ouverte par A. C connaît A mais A ne lui a jamais parlé.
reset role; set role authenticated; select set_config('test.uid', :C, false);
select public.start_direct(:A) as ca \gset
select set_config('test.uid', :A, false);
select :A || '/' || :A || '/eeeeeeee-0000-4000-8000-000000000005.mp4' as sf \gset
select public.start_upload(:'sf', 10, 'video/mp4');
insert into public.statuses (user_id, file_path, file_name, file_type, file_size) values (:A, :'sf', 'a.mp4', 'video/mp4', 10);
insert into public.statuses (user_id, body, bg) values (:A, 'Coucou', '#E0315B') returning id as st \gset
select pg_temp.refuse(format('insert into public.statuses (user_id, body) values (%L, ''x'')', :B), 'publier un statut au nom d’un autre');
select pg_temp.refuse(format('insert into public.statuses (user_id, body, expires_at) values (%L, ''x'', now() + interval ''1 year'')', :A), 'statut qui dure plus de 24 h');
select pg_temp.refuse(format('insert into public.statuses (user_id, file_path, file_name, file_type, file_size) values (%L, %L, ''a'', ''video/mp4'', 9)', :A, :'f'), 'statut avec un fichier de discussion');
select set_config('test.uid', :B, false);
select pg_temp.ok((select count(*) = 2 from public.status_feed()), 'B voit les statuts de A');
insert into public.status_views (status_id, user_id) values (:'st', :B);
select pg_temp.ok((select count(*) = 1 from public.status_feed() where seen and views is null), 'statut marqué comme vu, vues cachées');
select pg_temp.ok((select count(*) = 2 from public.readable_files(array[:'sf', :'sf' || '.jpg', 'x', null])), 'B ouvre la vidéo du statut et son aperçu');
delete from public.statuses;
select set_config('test.uid', :C, false);
select pg_temp.ok((select count(*) = 0 from public.status_feed()) and (select count(*) = 0 from public.readable_files(array[:'sf'])), 'C ne voit pas les statuts de A sans que A lui ait écrit');
select pg_temp.refuse(format('insert into public.status_views (status_id, user_id) values (%L, %L)', :'st', :C), 'C marque un statut invisible');
select set_config('test.uid', :A, false);
select pg_temp.ok((select views = 1 from public.status_feed() where id = :'st'), 'A voit le nombre de vues, B n’a rien pu effacer');
insert into public.messages (conversation_id, sender_id, body) values (:'ca', :A, 'Oui ?');
select set_config('test.uid', :C, false);
select pg_temp.ok((select count(*) = 2 from public.status_feed()), 'C les voit une fois que A lui a écrit');
-- Canaux
select set_config('test.uid', :A, false);
select public.create_channel(' Actus ', '') as ch \gset
insert into public.posts (channel_id, body) values (:'ch', 'Première') returning id as po \gset
select set_config('test.uid', :C, false);
select pg_temp.ok((select count(*) = 1 from public.channel_list('act') where not mine and not following), 'C découvre le canal');
insert into public.channel_follows (channel_id, user_id) values (:'ch', :C); insert into public.post_likes (post_id, user_id) values (:'po', :C);
select pg_temp.ok((select followers = 1 and following and unread = 0 from public.channel_list()), 'C suit le canal');
select pg_temp.refuse(format('insert into public.posts (channel_id, body) values (%L, ''x'')', :'ch'), 'publier dans le canal d’un autre');
select pg_temp.refuse(format('select public.start_upload(%L, 1, ''a/b'')', :'ch' || '/' || :C || '/eeeeeeee-0000-4000-8000-000000000006.jpg'), 'déposer un fichier dans le canal d’un autre');
delete from public.posts; delete from public.channels; update public.channels set name = 'Pris';
select set_config('test.uid', :B, false);
select pg_temp.ok((select count(*) = 0 from public.channel_follows), 'la liste des abonnés est privée');
select pg_temp.refuse('select * from public.expired_files()', 'lancer le ménage sans être le serveur');
select set_config('test.uid', :A, false);
select pg_temp.refuse(format('insert into public.channel_follows (channel_id, user_id) values (%L, %L)', :'ch', :A), 'suivre son propre canal');
insert into public.posts (channel_id, body, file_path, file_name, file_type, file_size) values (:'ch', 'Deux', :'ch' || '/' || :A || '/eeeeeeee-0000-4000-8000-000000000007.jpg', 'a.jpg', 'image/jpeg', 3);
select pg_temp.ok((select count(*) = 2 and max(likes) = 1 from public.channel_posts(:'ch')) and (select name = 'Actus' from public.channels), 'publications et j’aime comptés, canal intact');
select set_config('test.uid', :C, false);
select pg_temp.ok((select count(*) = 1 from public.channel_posts(:'ch') where liked), 'C retrouve son j’aime');
reset role;
select pg_temp.ok((select count(*) = 1 from realtime.messages where event = 'channel' and topic = 'user:' || :C) and (select count(*) = 2 from realtime.messages where event = 'status' and topic = 'user:' || :B) and (select count(*) = 0 from realtime.messages where event = 'status' and topic = 'user:' || :C), 'seuls les bons contacts et abonnés sont prévenus');
update public.statuses set expires_at = now() - interval '1 second';
select set_config('test.uid', :B, false); set role authenticated;
select pg_temp.ok((select count(*) = 0 from public.statuses) and (select count(*) = 0 from public.readable_files(array[:'sf'])), 'un statut expiré disparaît, sa vidéo aussi');
reset role; update public.uploads set created_at = now() - interval '26 hours' where path = :'sf';
set role service_role; select pg_temp.ok((select array_agg(x) = array[:'sf'] from public.expired_files() x), 'le ménage ne vise que le fichier expiré');
select public.files_removed(array[:'sf']); select pg_temp.ok((select count(*) = 0 from public.expired_files()), 'ménage terminé');
reset role; set role anon;
select pg_temp.refuse('select * from public.channels', 'visiteur lit les canaux');
-- Appels. D est un inconnu : A ne lui a jamais parlé.
reset role; select set_config('test.uid', '', false);
insert into auth.users values ('dddddddd-0000-4000-8000-00000000000d', '{"name":"Dan"}');
\set D '''dddddddd-0000-4000-8000-00000000000d'''
set role authenticated; select set_config('test.uid', :D, false);
select public.start_direct(:A) as da \gset
select pg_temp.refuse(format('select public.start_call(%L, true)', :'da'), 'un inconnu ne peut pas faire sonner A');
select pg_temp.refuse(format('select public.start_call(%L, true)', :'conv'), 'appeler dans la discussion des autres');
select set_config('test.uid', :B, false); insert into public.messages (conversation_id, sender_id, body) values (:'conv', :B, 'ok');
select set_config('test.uid', :A, false);
select public.start_call(:'conv', true) as ca1 \gset
select :'ca1' as ca0 \gset
select public.start_call(:'conv', true) as ca1 \gset
select pg_temp.ok(:'ca1' <> :'ca0' and (select count(*) = 1 from public.calls where ended_at is null) and public.ping_call(:'ca1'), 'rappeler fait sonner de nouveau, un seul appel à la fois');
select pg_temp.refuse('insert into public.calls (conversation_id) values (null)', 'créer un appel sans fonction');
select set_config('test.uid', :C, false);
select pg_temp.ok((select count(*) = 0 from public.my_calls()) and (select count(*) = 0 from public.call_people) and not public.ping_call(:'ca1'), 'C ne voit pas l’appel');
select pg_temp.refuse(format('select public.join_call(%L)', :'ca1'), 'C rejoint l’appel des autres'); select public.leave_call(:'ca1');
select set_config('test.uid', :B, false);
select pg_temp.ok((select not joined and ended_at is null and answered_at is null and live = 1 from public.my_calls() where id = :'ca1'), 'B voit l’appel sonner, C n’a pas pu le couper');
select public.join_call(:'ca1');
select pg_temp.ok((select joined and answered_at is not null and live = 2 from public.my_calls() where id = :'ca1'), 'B a décroché');
select pg_temp.ok(public.start_call(:'conv', false) = :'ca1'::uuid, 'appeler pendant un appel le rejoint');
select public.leave_call(:'ca1');
select set_config('test.uid', :A, false);
select pg_temp.ok((select ended_at is not null from public.my_calls() where id = :'ca1') and not public.ping_call(:'ca1'), 'à deux, raccrocher termine l’appel');
select pg_temp.refuse(format('select public.join_call(%L)', :'ca1'), 'rejoindre un appel terminé');
select public.start_call(:'conv', false) as ca2 \gset
reset role; update public.call_people set seen_at = now() - interval '2 minutes' where call_id = :'ca2'; select private.close_stale_calls();
select pg_temp.ok((select ended_at < now() - interval '1 minute' from public.calls where id = :'ca2'), 'un appel abandonné se ferme seul');
set role authenticated; select public.create_group('Trio', array[:B, :C]::uuid[]) as g3 \gset
select public.start_call(:'g3', false) as ca3 \gset
select set_config('test.uid', :C, false); select public.leave_call(:'ca3');
select set_config('test.uid', :B, false); select public.join_call(:'ca3');
select set_config('test.uid', :A, false); select public.leave_call(:'ca3');
select pg_temp.ok((select ended_at is null and live = 1 from public.my_calls() where id = :'ca3'), 'en groupe, l’appel continue');
select set_config('test.uid', :B, false); select public.leave_call(:'ca3');
select pg_temp.ok((select ended_at is not null from public.my_calls() where id = :'ca3'), 'il finit quand le dernier part');
-- Notifications
reset role; delete from public.push_subs; set role authenticated; select set_config('test.uid', :B, false);
select repeat('a', 87) as k, repeat('b', 22) as au \gset
select public.save_push('https://fcm.googleapis.com/fcm/send/bob', :'k', :'au');
select pg_temp.refuse(format('select public.save_push(''https://interne.exemple/x'', %L, %L)', :'k', :'au'), 'faire écrire le serveur ailleurs');
select pg_temp.refuse(format('select public.save_push(''https://fcm.googleapis.com.pirate.fr/x'', %L, %L)', :'k', :'au'), 'imiter un service connu');
select pg_temp.refuse('select * from public.push_subs', 'lire les appareils');
select pg_temp.refuse('select * from public.push_config()', 'lire les clés de notification');
select pg_temp.refuse(format('select * from public.push_targets(''message'', %L)', :'msg'), 'lire les destinataires');
select set_config('test.uid', :A, false); select public.drop_push('https://fcm.googleapis.com/fcm/send/bob');
insert into public.messages (conversation_id, sender_id, body) values (:'conv', :A, 'Coucou Bob') returning id as nm \gset
select public.start_call(:'conv', true) as nc \gset
reset role; set role service_role;
select pg_temp.ok((select count(*) = 1 and min(title) = 'Awa' and min(body) = '' from public.push_targets('message', :'nm')), 'B est prévenu avec le nom seul, son appareil est resté');
reset role; set role authenticated; select set_config('test.uid', :B, false); select public.save_push('https://fcm.googleapis.com/fcm/send/bob', :'k', :'au', true); select public.save_push('https://fcm.googleapis.com/fcm/send/bob', :'k', :'au');
select set_config('test.uid', :A, false); reset role; set role service_role;
select pg_temp.ok((select body = 'Coucou Bob' from public.push_targets('message', :'nm')), 'le texte s’affiche si B le choisit, et ce choix est gardé');
select pg_temp.ok((select body = 'Appel vidéo entrant' from public.push_targets('call', :'nc')) and (select count(*) = 0 from public.push_targets('missed', :'nc')), 'B est prévenu de l’appel');
reset role; set role authenticated; select public.leave_call(:'nc'); reset role; set role service_role;
select pg_temp.ok((select body = 'Appel manqué' from public.push_targets('missed', :'nc')) and (select count(*) = 0 from public.push_targets('call', :'nc')), 'puis de l’appel manqué');
reset role; update public.members set muted = true where conversation_id = :'conv' and user_id = :B; set role service_role;
select pg_temp.ok((select count(*) = 0 from public.push_targets('message', :'nm')), 'rien en sourdine');
-- Profil
reset role; set role authenticated; select set_config('test.uid', :A, false);
update public.profiles set about = 'Au soleil', avatar_url = 'https://ocqsblbvbaaxxorghhtp.supabase.co/storage/v1/object/public/avatars/' || :A || '/eeeeeeee-0000-4000-8000-00000000000a.jpg' where id = :A;
select pg_temp.ok((select about = 'Au soleil' and avatar_url like '%00a.jpg' from public.profiles where id = :A), 'A change sa photo et sa présentation');
select pg_temp.refuse('update public.profiles set avatar_url = ''https://pisteur.exemple/a.jpg''', 'photo hébergée ailleurs');
select pg_temp.refuse(format('update public.profiles set avatar_url = %L', 'https://ocqsblbvbaaxxorghhtp.supabase.co/storage/v1/object/public/avatars/' || :B || '/eeeeeeee-0000-4000-8000-00000000000a.jpg'), 'utiliser la photo d’un autre');
insert into storage.objects values ('avatars', :A || '/eeeeeeee-0000-4000-8000-00000000000a.jpg');
select pg_temp.refuse(format('insert into storage.objects values (''avatars'', %L)', :B || '/eeeeeeee-0000-4000-8000-00000000000b.jpg'), 'déposer une photo chez un autre');
select set_config('test.uid', :B, false); delete from storage.objects; update public.profiles set about = 'x' where id = :A;
select pg_temp.ok((select about = 'Au soleil' from public.profiles where id = :A), 'B voit la présentation de A sans pouvoir la changer');
reset role; select pg_temp.ok((select count(*) = 1 from storage.objects), 'B n’a pas pu effacer la photo de A');
-- Photos des groupes et des canaux : A administre, B est membre.
reset role; delete from storage.objects; set role authenticated; select set_config('test.uid', :A, false);
select public.create_group('Photo', array[:B]::uuid[]) as gp \gset
select public.create_channel('Photo', '') as cp \gset
select 'https://ocqsblbvbaaxxorghhtp.supabase.co/storage/v1/object/public/avatars/' as base \gset
insert into storage.objects values ('avatars', :'gp' || '/eeeeeeee-0000-4000-8000-00000000000a.jpg'), ('avatars', :'cp' || '/eeeeeeee-0000-4000-8000-00000000000a.jpg');
update public.conversations set avatar_url = :'base' || id || '/eeeeeeee-0000-4000-8000-00000000000a.jpg' where id = :'gp';
update public.channels set avatar_url = :'base' || id || '/eeeeeeee-0000-4000-8000-00000000000a.jpg' where id = :'cp';
select pg_temp.ok((select avatar_url is not null from public.my_conversations() where id = :'gp') and (select avatar_url is not null from public.channel_list('', :'cp') where id = :'cp'), 'A pose la photo du groupe et du canal');
select pg_temp.refuse(format('update public.conversations set avatar_url = ''https://pisteur.exemple/a.jpg'' where id = %L', :'gp'), 'photo de groupe hébergée ailleurs');
select pg_temp.refuse(format('update public.channels set avatar_url = ''https://pisteur.exemple/a.jpg'' where id = %L', :'cp'), 'photo de canal hébergée ailleurs');
select set_config('test.uid', :B, false);
update public.conversations set avatar_url = null, name = 'Pris' where id = :'gp'; update public.channels set avatar_url = null where id = :'cp'; delete from storage.objects;
select pg_temp.ok((select avatar_url is not null and name = 'Photo' from public.my_conversations() where id = :'gp') and (select avatar_url is not null from public.channels where id = :'cp'), 'un simple membre ne change rien');
select pg_temp.refuse(format('insert into storage.objects values (''avatars'', %L)', :'gp' || '/eeeeeeee-0000-4000-8000-00000000000b.jpg'), 'un simple membre dépose une photo de groupe');
select pg_temp.refuse(format('insert into storage.objects values (''avatars'', %L)', :'cp' || '/eeeeeeee-0000-4000-8000-00000000000b.jpg'), 'déposer la photo du canal d’un autre');
reset role; select pg_temp.ok((select count(*) = 2 from storage.objects), 'ni ne supprime les photos');
-- Répondre depuis une notification
reset role; set role authenticated; select set_config('test.uid', :A, false);
select pg_temp.refuse(format('select public.answer_push(%L, %L, gen_random_uuid(), ''x'')', :B, :'conv'), 'répondre à la place de B');
reset role; set role service_role;
select public.answer_push(:B, :'conv', 'eeeeeeee-0000-4000-8000-0000000000f1', ' Ok ! '); select public.answer_push(:B, :'conv', 'eeeeeeee-0000-4000-8000-0000000000f1', 'Ok !');
select pg_temp.refuse(format('select public.answer_push(%L, %L, gen_random_uuid(), ''x'')', :D, :'conv'), 'répondre sans être membre');
reset role; select pg_temp.ok((select count(*) = 1 from public.messages where id = 'eeeeeeee-0000-4000-8000-0000000000f1' and sender_id = :B and body = 'Ok !'), 'la réponse part une seule fois, au nom de B');
-- Bloquer : B bloque A.
reset role; update auth.users set email = 'Bob@Exemple.fr', email_confirmed_at = now() where id = :B; update auth.users set email = 'pas@confirme.fr' where id = :C;
set role authenticated; select set_config('test.uid', :B, false); insert into public.blocks (blocker_id, blocked_id) values (:B, :A);
select pg_temp.refuse(format('insert into public.blocks (blocker_id, blocked_id) values (%L, %L)', :C, :A), 'bloquer au nom d’un autre');
select set_config('test.uid', :A, false);
select pg_temp.refuse(format('insert into public.messages (conversation_id, sender_id, body) values (%L, %L, ''x'')', :'conv', :A), 'écrire à quelqu’un qui m’a bloqué');
select pg_temp.refuse(format('select public.start_call(%L, true)', :'conv'), 'appeler quelqu’un qui m’a bloqué');
select pg_temp.refuse(format('select public.create_group(''Piège'', array[%L]::uuid[])', :B), 'mettre dans un groupe quelqu’un qui m’a bloqué');
select pg_temp.ok((select count(*) = 0 from public.find_profile('ubbbbbbbb00004000')) and (select count(*) = 0 from public.blocks) and not private.topic_allowed('conv:' || :'conv'), 'A ne trouve plus B, ignore qu’il est bloqué et ne voit plus sa présence');
select pg_temp.ok(public.start_direct(:B) = :'conv'::uuid, 'l’ancienne discussion reste lisible');
select encode(sha256(convert_to('mail:bob@exemple.fr', 'UTF8')), 'hex') as km \gset
select encode(sha256(convert_to('mail:pas@confirme.fr', 'UTF8')), 'hex') as kc \gset
select pg_temp.ok((select count(*) = 0 from public.match_contacts(array[:'km', :'kc'])), 'contacts : ni bloqué, ni adresse non confirmée');
reset role; set role service_role; select pg_temp.refuse(format('select public.answer_push(%L, %L, gen_random_uuid(), ''x'')', :A, :'conv'), 'répondre par notification malgré le blocage');
reset role; set role authenticated; select set_config('test.uid', :B, false); delete from public.blocks; select set_config('test.uid', :A, false);
insert into public.messages (conversation_id, sender_id, body) values (:'conv', :A, 'Méchant message') returning id as bad \gset
select pg_temp.ok((select count(*) = 1 from public.match_contacts(array[:'km']) where name = 'Nouveau membre' or name is not null), 'contacts : B est retrouvé une fois débloqué');
select set_config('test.uid', :B, false); insert into public.settings (user_id, findable) values (:B, false); select set_config('test.uid', :A, false);
select pg_temp.ok((select count(*) = 0 from public.match_contacts(array[:'km'])), 'contacts : B a choisi de ne pas être retrouvé');
-- Signaler et modérer : D est modérateur.
select set_config('test.uid', :C, false); select pg_temp.refuse(format('select public.report(''message'', %L, ''spam'')', :'bad'), 'signaler un message que je ne vois pas');
select set_config('test.uid', :B, false); select public.report('message', :'bad', 'harcelement', 'Il insiste'); select public.report('message', :'bad', 'harcelement');
select pg_temp.refuse('select * from public.reports', 'lire les signalements'); select pg_temp.refuse('select * from public.mod_reports()', 'modérer sans en avoir le droit');
reset role; insert into private.moderators values (:D); set role authenticated; select set_config('test.uid', :D, false);
select id as rp from public.mod_reports() \gset
select pg_temp.ok((select count(*) = 1 and min(excerpt) = 'Méchant message' and min(reason) = 'harcelement' from public.mod_reports()), 'le modérateur voit le signalement, une seule fois');
select public.mod_act(:'rp', 'suspendre'); select set_config('test.uid', :A, false);
select pg_temp.refuse(format('insert into public.messages (conversation_id, sender_id, body) values (%L, %L, ''x'')', :'conv', :A), 'compte suspendu : écrire');
select pg_temp.refuse(format('insert into public.statuses (user_id, body) values (%L, ''x'')', :A), 'compte suspendu : publier un statut');
select set_config('test.uid', :D, false); select public.mod_act(:'rp', 'retablir'); select public.mod_act(:'rp', 'supprimer'); select set_config('test.uid', :A, false);
select pg_temp.ok((select deleted_at is not null from public.messages where id = :'bad') and (select not suspended and not moderator from public.my_settings()), 'compte rétabli, message supprimé');
-- Vocal, police, refus d'appel
insert into public.messages (conversation_id, sender_id, file_path, file_name, file_type, file_size, file_ms, file_wave, file_r2) values (:'conv', :A, :'conv' || '/' || :A || '/eeeeeeee-0000-4000-8000-0000000000aa.m4a', 'Vocal.m4a', 'audio/mp4', 9, 3200, '0123456789abcdef', true);
select pg_temp.ok((select last_file_wave is not null from public.my_conversations() where id = :'conv'), 'message vocal');
insert into public.statuses (user_id, body, font) values (:A, 'Joli', 'caveat'); select pg_temp.refuse(format('insert into public.statuses (user_id, body, font) values (%L, ''x'', ''comic'')', :A), 'police inconnue');
select public.start_call(:'conv', true) as cz \gset
reset role; set role service_role; select public.decline_push(:C, :'cz'); select public.decline_push(:B, :'cz');
reset role; select pg_temp.ok((select ended_at is not null from public.calls where id = :'cz') and (select count(*) = 0 from public.call_people where call_id = :'cz' and user_id = :C), 'B refuse l’appel depuis la notification');
-- Envoi terminé en arrière-plan
reset role; set role authenticated; select set_config('test.uid', :A, false);
select pg_temp.refuse(format('select public.finish_upload(%L, ''chat'', ''x'', ''{}'')', :B), 'terminer un envoi à la place d’un autre');
reset role; set role service_role;
select :'conv' || '/' || :A || '/eeeeeeee-0000-4000-8000-0000000000bb.mp4' as bg \gset
select jsonb_build_object('id', 'eeeeeeee-0000-4000-8000-0000000000bb', 'file_path', :'bg', 'file_name', 'film.mp4', 'file_type', 'video/mp4', 'file_size', 9, 'sender_id', :B, 'created_at', '2000-01-01') as bgr \gset
select public.finish_upload(:A, 'chat', :'bg', :'bgr'); select public.finish_upload(:A, 'chat', :'bg', :'bgr');
select pg_temp.refuse(format('select public.finish_upload(%L, ''chat'', %L, %L)', :B, :'bg', :'bgr'), 'ticket d’un autre');
select pg_temp.refuse(format('select public.finish_upload(%L, ''chan'', %L, %L)', :A, :'bg', :'bgr'), 'détourner un envoi vers un canal');
reset role; select pg_temp.ok((select count(*) = 1 from public.messages where file_path = :'bg' and sender_id = :A and created_at > now() - interval '1 hour'), 'envoi terminé une seule fois, au bon nom et à la bonne date');
-- Pause du jour
reset role; select private.plan_pause(current_date - 1), private.plan_pause(current_date), private.plan_pause(current_date + 1);
update public.pauses set opens_at = now() + (day - current_date) * interval '1 day' - interval '1 minute';
select pg_temp.ok((select count(*) = 3 and count(distinct question) = 3 from public.pauses), 'trois questions différentes');
delete from public.blocks; set role authenticated; select set_config('test.uid', :A, false);
select pg_temp.refuse('select * from public.pauses', 'lire la question de demain');
insert into public.pause_answers (id, day, user_id, body) values ('99999999-0000-4000-8000-000000000001', current_date, :A, 'Le ciel');
select pg_temp.refuse(format('insert into public.pause_answers (day, user_id, body) values (current_date, %L, ''deux'')', :A), 'répondre deux fois');
select pg_temp.refuse(format('insert into public.pause_answers (day, user_id, body) values (current_date + 1, %L, ''avance'')', :A), 'répondre à demain');
select pg_temp.refuse(format('insert into public.pause_answers (day, user_id, body) values (current_date, %L, ''faux'')', :B), 'répondre pour un autre');
select set_config('test.uid', :B, false);
select pg_temp.ok((select count(*) = 0 from public.pause_answers), 'rien à voir avant de répondre');
select pg_temp.ok((public.pause_now() ->> 'answered') = 'false' and jsonb_array_length(public.pause_now() -> 'friends') = 1 and jsonb_array_length(public.pause_now() -> 'answers') = 0, 'on sait qui a répondu, pas quoi');
insert into public.pause_answers (id, day, user_id, body) values ('99999999-0000-4000-8000-000000000002', current_date, :B, 'La mer');
select pg_temp.ok((select count(*) = 2 from public.pause_answers) and jsonb_array_length(public.pause_now() -> 'answers') = 2 and (public.pause_now() ->> 'streak')::int = 1, 'tout s’ouvre après la réponse');
insert into public.pause_likes values ('99999999-0000-4000-8000-000000000001', :B); select public.report('pause', '99999999-0000-4000-8000-000000000001', 'spam');
select pg_temp.refuse(format('insert into public.pause_likes values (''99999999-0000-4000-8000-000000000002'', %L)', :B), 'aimer sa réponse');
reset role; insert into auth.users values ('d4d4d4d4-1111-4000-8000-000000000004', '{"full_name":"Dina"}'); set role authenticated;
select set_config('test.uid', 'd4d4d4d4-1111-4000-8000-000000000004', false); insert into public.pause_answers (day, user_id, body) values (current_date, 'd4d4d4d4-1111-4000-8000-000000000004', 'Moi');
select pg_temp.ok((select count(*) = 1 from public.pause_answers), 'un inconnu ne voit que sa réponse');
select pg_temp.refuse('select * from public.pause_targets(gen_random_uuid())', 'lister les appareils');
reset role; select private.tick_pause(); select pg_temp.ok((select announced from public.pauses where day = current_date), 'pause annoncée une fois');
-- Chiffrement
reset role; insert into auth.users values ('e5e5e5e5-1111-4000-8000-000000000005', '{"full_name":"Eli"}'), ('f6f6f6f6-1111-4000-8000-000000000006', '{"full_name":"Fay"}'), ('a7a7a7a7-1111-4000-8000-000000000007', '{"full_name":"Gus"}');
\set E '''e5e5e5e5-1111-4000-8000-000000000005'''
\set F '''f6f6f6f6-1111-4000-8000-000000000006'''
\set G '''a7a7a7a7-1111-4000-8000-000000000007'''
select repeat('A', 87) as pa, repeat('B', 87) as pb, repeat('C', 87) as pc, repeat('w', 100) as w \gset
\set de '''e0000000-0000-4000-8000-000000000001'''
\set df '''f0000000-0000-4000-8000-000000000001'''
\set df2 '''f0000000-0000-4000-8000-000000000002'''
\set k1 '''10000000-0000-4000-8000-000000000001'''
\set k2 '''10000000-0000-4000-8000-000000000002'''
set role authenticated; select set_config('test.uid', :E, false); select public.start_direct(:F) as cf \gset
select public.register_device(:de, :'pa', 'iPhone'); insert into public.messages (conversation_id, sender_id, body) values (:'cf', :E, 'en clair');
select pg_temp.ok((public.conv_crypto(:'cf') ->> 'ready') = 'false', 'pas prêt tant que l’autre n’a pas de clé');
select pg_temp.refuse(format('select public.new_epoch(%L, %L, %L, %L)', :k1, :'cf', :de, jsonb_build_array(jsonb_build_object('device', :de, 'wrapped', :'w'))), 'chiffrer trop tôt');
select set_config('test.uid', :F, false); select public.register_device(:df, :'pb', 'Android');
select pg_temp.refuse(format('select public.register_device(%L, %L, ''x'')', :de, :'pb'), 'voler l’appareil d’un autre');
select set_config('test.uid', :E, false);
select pg_temp.ok((public.conv_crypto(:'cf') ->> 'ready') = 'true' and jsonb_array_length(public.conv_crypto(:'cf') -> 'devices') = 2, 'prêt, deux appareils');
select pg_temp.refuse(format('select public.new_epoch(%L, %L, %L, %L)', :k1, :'cf', :de, jsonb_build_array(jsonb_build_object('device', :de, 'wrapped', :'w'))), 'oublier un appareil');
select public.new_epoch(:k1, :'cf', :de, jsonb_build_array(jsonb_build_object('device', :de, 'wrapped', :'w'), jsonb_build_object('device', :df, 'wrapped', :'w')));
insert into public.messages (id, conversation_id, sender_id, enc, ek) values ('20000000-0000-4000-8000-000000000001', :'cf', :E, 'abc', :k1);
select pg_temp.refuse(format('insert into public.messages (conversation_id, sender_id, body) values (%L, %L, ''clair'')', :'cf', :E), 'revenir au texte en clair');
select pg_temp.refuse(format('insert into public.messages (conversation_id, sender_id, body, enc, ek) values (%L, %L, ''clair'', ''abc'', %L)', :'cf', :E, :k1), 'texte clair à côté du chiffré');
select pg_temp.refuse('select * from public.devices', 'lire les appareils'); select pg_temp.refuse('select * from public.conv_keys', 'lire les clés scellées');
select pg_temp.ok((select last_enc = 'abc' and last_body is null and ek = :k1 from public.my_conversations() where id = :'cf'), 'la liste donne le texte chiffré');
select pg_temp.ok((select count(*) = 0 from public.my_key(:k1, :df)), 'la clé scellée d’un autre appareil reste invisible');
select set_config('test.uid', :F, false); select pg_temp.ok((select by_device = :de and by_pub = :'pa' from public.my_key(:k1, :df)), 'F reçoit sa clé scellée');
select public.register_device(:df2, :'pc', 'Ordinateur');
select set_config('test.uid', :E, false); select pg_temp.ok((public.conv_crypto(:'cf') ->> 'ok') = 'false', 'nouvel appareil : il faut une nouvelle clé');
select pg_temp.refuse(format('insert into public.messages (conversation_id, sender_id, enc, ek) values (%L, %L, ''abc'', %L)', :'cf', :E, :k1), 'envoyer avec l’ancienne clé');
select public.new_epoch(:k2, :'cf', :de, jsonb_build_array(jsonb_build_object('device', :de, 'wrapped', :'w'), jsonb_build_object('device', :df, 'wrapped', :'w'), jsonb_build_object('device', :df2, 'wrapped', :'w')));
insert into public.messages (conversation_id, sender_id, enc, ek) values (:'cf', :E, 'def', :k2);
select set_config('test.uid', :G, false); select pg_temp.refuse(format('select public.conv_crypto(%L)', :'cf'), 'un étranger demande les clés');
select set_config('test.uid', :F, false); select public.report('message', '20000000-0000-4000-8000-000000000001', 'spam', null, 'le texte'); select public.remove_device(:df2);
select pg_temp.ok((public.conv_crypto(:'cf') ->> 'ok') = 'true' and (select count(*) = 1 from public.my_devices()), 'retirer un appareil');
reset role; select pg_temp.ok((select excerpt like '%le texte' from public.reports where target_id = '20000000-0000-4000-8000-000000000001'), 'signalement avec le texte fourni');
set role service_role; select set_config('test.uid', '', false); select public.answer_push(:F, :'cf', '20000000-0000-4000-8000-000000000009', null, 'xyz', :k2);
select pg_temp.refuse(format('select public.answer_push(%L, %L, gen_random_uuid(), ''clair'')', :F, :'cf'), 'réponse en clair depuis une notification');
reset role; insert into public.push_subs (endpoint, user_id, p256dh, auth, show_text, device_id) values ('https://web.push.apple.com/zz', :F, repeat('p', 87), repeat('a', 22), true, :df);
select pg_temp.ok((select enc = 'def' and wrapped = :'w' and by_pub = :'pa' and body = 'Nouveau message' from public.push_targets('message', (select id from public.messages where enc = 'def')) where endpoint like '%/zz'), 'la notification part chiffrée');
set role authenticated; select set_config('test.uid', :E, false); select public.create_group('Trio', array[:F, :G]::uuid[]) as gr \gset
select pg_temp.refuse(format('select public.new_epoch(gen_random_uuid(), %L, %L, %L)', :'gr', :de, jsonb_build_array(jsonb_build_object('device', :de, 'wrapped', :'w'), jsonb_build_object('device', :df, 'wrapped', :'w'))), 'groupe pas prêt');
-- Autour de moi (E et F se sont écrit ; G est inconnu de E)
reset role; delete from public.blocks; set role authenticated; select set_config('test.uid', :E, false); select public.share_position(48.85661, 2.35222);
select pg_temp.ok((select count(*) = 0 from public.friends_near(30)), 'personne tant que l’autre ne partage pas');
select set_config('test.uid', :F, false); select pg_temp.ok((select count(*) = 0 from public.friends_near(30)), 'réciproque : sans partager, on ne voit rien');
select public.share_position(48.90, 2.35); select pg_temp.ok((select count(*) = 1 and min(km) = 4 from public.friends_near(30)), 'F voit E à 4 km');
select set_config('test.uid', :G, false); select public.share_position(48.85, 2.35); select pg_temp.ok((select count(*) = 0 from public.friends_near(30)), 'un inconnu à côté reste invisible');
select pg_temp.refuse('select * from public.positions', 'lire les positions');
select set_config('test.uid', :F, false); select public.share_position(43.3, 5.4); select set_config('test.uid', :E, false); select pg_temp.ok((select count(*) = 0 from public.friends_near(30)), 'trop loin');
reset role; select pg_temp.ok((select lat = 48.86 and lon = 2.35 from public.positions where user_id = :E), 'position arrondie'); set role authenticated;
select set_config('test.uid', :E, false); insert into public.events (id, user_id, title, place, lat, lon, starts_at) values ('77777777-0000-4000-8000-000000000001', :E, 'Pique-nique', 'Parc', 48.86, 2.34, now() + interval '1 day');
select pg_temp.refuse(format('insert into public.events (user_id, title, place, lat, lon, starts_at) values (%L, ''Faux'', ''x y'', 1, 1, now() + interval ''1 day'')', :F), 'créer au nom d’un autre');
select pg_temp.refuse(format('insert into public.events (user_id, title, place, lat, lon, starts_at) values (%L, ''Vieux'', ''Parc'', 1, 1, now() - interval ''2 days'')', :E), 'événement passé');
select set_config('test.uid', :F, false); insert into public.event_going values ('77777777-0000-4000-8000-000000000001', :F);
select set_config('test.uid', :G, false); select pg_temp.ok((select count(*) = 1 and min(going) = 1 and min(cardinality(friends)) = 0 from public.events_near(48.85, 2.35, 10)), 'événement visible, sans noms d’inconnus');
select pg_temp.ok((select count(*) = 0 from public.events_near(45.7, 4.8, 30)), 'pas ailleurs'); delete from public.events; select public.report('event', '77777777-0000-4000-8000-000000000001', 'arnaque');
select set_config('test.uid', :E, false); select pg_temp.ok((select friends = array['Fay'] from public.events_near(48.85, 2.35, 10)), 'E voit que Fay y va'); select public.stop_position();
reset role; select pg_temp.ok((select count(*) = 1 from public.events) and not exists (select 1 from public.positions where user_id = :E), 'événement protégé, partage arrêté');
-- Boutique : E vend, F achète, G est extérieur.
\set P '''https://ocqsblbvbaaxxorghhtp.supabase.co/storage/v1/object/public/avatars/'''
\set H '''90000000-0000-4000-8000-000000000001'''
set role authenticated; select set_config('test.uid', :E, false);
select pg_temp.refuse(format('insert into public.shops (id, owner_id, name) values (%L, %L, ''Chez Eli'')', :H, :E), 'choisir l’id de sa boutique');
select public.ask_shop('Chez Eli', null, 'Pagnes et tissus au marché', 40, 'Libreville', '+241 01 02 03 04') as shop \gset
select pg_temp.refuse(format('insert into public.products (shop_id, title, price, photos) values (%L, ''Pagne'', 10, array[%L])', :'shop', :P || :'shop' || '/91000000-0000-4000-8000-0000000000aa.jpg'), 'publier avant l’accord de la modération');
select pg_temp.refuse(format('update public.shops set status = ''yes'' where id = %L', :'shop'), 'accepter sa propre demande');
select pg_temp.refuse(format('select public.mod_shop(%L, true)', :'shop'), 'accepter sans être modérateur');
select pg_temp.refuse('select * from public.mod_shops()', 'lire les demandes sans être modérateur');
select pg_temp.ok(not private.avatar_allowed(:'shop' || '/91000000-0000-4000-8000-0000000000aa.jpg'), 'pas de photo avant l’accord');
select set_config('test.uid', :F, false); select pg_temp.ok((select count(*) = 0 from public.shops), 'une demande est invisible pour les autres');
reset role; insert into private.moderators values (:G) on conflict do nothing; set role authenticated; select set_config('test.uid', :G, false);
select pg_temp.ok((select items = 40 and city = 'Libreville' and phone = '+24101020304' from public.mod_shops() where id = :'shop'), 'la modération lit la demande'); select public.mod_shop(:'shop', false);
select set_config('test.uid', :E, false); select pg_temp.ok((select status = 'refused' from public.shops where id = :'shop'), 'demande refusée');
select pg_temp.ok(public.ask_shop('Chez Eli', null, 'Pagnes et tissus au marché', 60, 'Libreville', '+24101020304') = :'shop'::uuid, 'refaire une demande');
select set_config('test.uid', :G, false); select public.mod_shop(:'shop', true); select pg_temp.refuse(format('select public.mod_shop(%L, false)', :'shop'), 'décider deux fois');
reset role; delete from private.moderators where user_id = :G; select pg_temp.ok((select count(*) = 0 from private.shop_requests), 'les détails de la demande sont effacés'); set role authenticated; select set_config('test.uid', :E, false);
select pg_temp.refuse('select public.ask_shop(''Deux'', null, ''Pagnes et tissus'', 5, ''Oyem'', ''+24101020304'')', 'redemander avec une boutique ouverte');
select pg_temp.refuse(format('insert into public.shops (owner_id, name) values (%L, ''Faux'')', :F), 'ouvrir une boutique au nom d’un autre');
select pg_temp.refuse(format('insert into public.shops (owner_id, name) values (%L, ''Deux'')', :E), 'deux boutiques');
insert into public.products (id, shop_id, title, price, photos) values ('91000000-0000-4000-8000-000000000001', :'shop', 'Pagne wax', 7500, array[:P || :'shop' || '/91000000-0000-4000-8000-0000000000aa.jpg']);
select pg_temp.refuse(format('insert into public.products (shop_id, title, price, photos) values (%L, ''x y'', 10, array[''https://exemple.com/a.jpg''])', :'shop'), 'photo venue d’ailleurs');
select pg_temp.ok(private.avatar_allowed(:'shop' || '/91000000-0000-4000-8000-0000000000aa.jpg'), 'le commerçant dépose ses photos');
select set_config('test.uid', :F, false);
select pg_temp.ok(not private.avatar_allowed(:'shop' || '/91000000-0000-4000-8000-0000000000aa.jpg'), 'un client ne dépose rien dans la boutique');
select pg_temp.ok((select count(*) = 1 from public.products), 'F voit l’article');
select pg_temp.refuse(format('insert into public.products (shop_id, title, price, photos) values (%L, ''Faux'', 1, array[%L])', :'shop', :P || :'shop' || '/91000000-0000-4000-8000-0000000000cc.jpg'), 'publier dans la boutique d’un autre');
update public.products set price = 1; select set_config('test.uid', :E, false); select pg_temp.ok((select price = 7500 from public.products), 'modifier le prix d’un autre : sans effet');
select set_config('test.uid', :F, false);
select pg_temp.refuse(format('insert into public.orders (shop_id, buyer_id, title, price, qty, total, phone, place) values (%L, %L, ''x'', 1, 1, 1, ''+22501020304'', ''Abidjan'')', :'shop', :F), 'écrire une commande directement');
select public.place_order('91000000-0000-4000-8000-000000000001', 3, '+225 01 02 03 04', 'Cocody, Abidjan', 'Le soir') as ord \gset
select pg_temp.ok((select total = 22500 and price = 7500 and phone = '+22501020304' and status = 'pending' from public.orders where id = :'ord'), 'prix et total calculés par la base');
select pg_temp.refuse('select public.place_order(''91000000-0000-4000-8000-000000000001'', 0, ''+22501020304'', ''Abidjan'')', 'quantité nulle');
select pg_temp.refuse(format('select public.set_order_status(%L, ''accepted'')', :'ord'), 'le client accepte sa propre commande');
select pg_temp.refuse('update public.orders set total = 1', 'modifier une commande directement');
select set_config('test.uid', :G, false);
select pg_temp.ok((select count(*) = 0 from public.orders), 'G ne voit pas les commandes des autres');
select pg_temp.refuse(format('select public.set_order_status(%L, ''refused'')', :'ord'), 'G refuse la commande d’un autre');
select set_config('test.uid', :E, false);
select pg_temp.refuse('select public.place_order(''91000000-0000-4000-8000-000000000001'', 1, ''+22501020304'', ''Abidjan'')', 'commander chez soi');
select pg_temp.ok((select count(*) = 1 from public.orders), 'E voit la commande reçue');
select public.set_order_status(:'ord', 'accepted');
select pg_temp.refuse(format('select public.set_order_status(%L, ''pending'')', :'ord'), 'revenir en arrière');
select public.set_order_status(:'ord', 'delivered');
select set_config('test.uid', :F, false); select pg_temp.refuse(format('select public.set_order_status(%L, ''cancelled'')', :'ord'), 'annuler une commande livrée');
select public.place_order('91000000-0000-4000-8000-000000000001', 1, '+22501020304', 'Abidjan') as ord2 \gset
select public.set_order_status(:'ord2', 'cancelled'); select pg_temp.ok((select status = 'cancelled' from public.orders where id = :'ord2'), 'le client annule tant que c’est en attente');
select set_config('test.uid', :E, false); insert into public.blocks (blocker_id, blocked_id) values (:E, :G);
select set_config('test.uid', :G, false);
select pg_temp.ok((select count(*) = 0 from public.products) and (select count(*) = 0 from public.shops), 'une personne bloquée ne voit plus la boutique');
select pg_temp.refuse('select public.place_order(''91000000-0000-4000-8000-000000000001'', 1, ''+22501020304'', ''Abidjan'')', 'une personne bloquée ne commande pas');
select set_config('test.uid', :E, false); update public.products set active = false;
select set_config('test.uid', :F, false); select pg_temp.ok((select count(*) = 0 from public.products), 'article retiré de la vente invisible');
select pg_temp.refuse('select public.place_order(''91000000-0000-4000-8000-000000000001'', 1, ''+22501020304'', ''Abidjan'')', 'commander un article retiré');
reset role; select pg_temp.ok((select count(*) >= 2 from realtime.messages where event = 'order'), 'client et commerçant prévenus en direct');
select pg_temp.ok((select count(*) = 0 from public.order_targets(:'ord2')), 'pas de notification pour une commande annulée');
-- Moments, publics depuis le 2026-12-30 : E publie ; F, H et C le voient ; G est bloqué par E (boutique).
insert into auth.users values ('b8b8b8b8-1111-4000-8000-000000000008', '{"full_name":"Hana"}');
\set H8 '''b8b8b8b8-1111-4000-8000-000000000008'''
\set M1 '''92000000-0000-4000-8000-000000000001'''
set role authenticated; select set_config('test.uid', :E, false); select public.start_direct(:H8) as ch \gset
select set_config('test.uid', :H8, false); insert into public.messages (conversation_id, sender_id, body) values (:'ch', :H8, 'Coucou');
select pg_temp.ok(private.sees(:E) and private.sees(:F), 'fil public : chacun voit les autres membres');
select set_config('test.uid', :E, false);
select pg_temp.ok(private.moment_file(:E || '/' || :M1 || '/93000000-0000-4000-8000-000000000001.jpg', true), 'déposer une photo avant de publier');
select pg_temp.ok(not private.moment_file(:F || '/' || :M1 || '/93000000-0000-4000-8000-000000000001.jpg', true), 'pas dans le dossier d’un autre');
insert into public.moments (id, user_id, body, photos) values (:M1, :E, 'Belle journée', array[:E || '/' || :M1 || '/93000000-0000-4000-8000-000000000001.jpg']);
select pg_temp.ok(not private.moment_file(:E || '/' || :M1 || '/93000000-0000-4000-8000-000000000002.jpg', true), 'plus d’ajout après publication');
select pg_temp.refuse(format('insert into public.moments (user_id, body) values (%L, ''x'')', :F), 'publier au nom d’un autre');
select pg_temp.refuse(format('insert into public.moments (user_id, photos) values (%L, array[%L])', :E, :F || '/x/y.jpg'), 'photo hors de son dossier');
select pg_temp.refuse(format('insert into public.moments (user_id, body) values (%L, ''  '')', :E), 'moment vide');
select pg_temp.refuse(format('insert into public.moments (user_id, body, created_at) values (%L, ''x'', ''2000-01-01'')', :E), 'falsifier la date');
select set_config('test.uid', :F, false);
select pg_temp.ok((select count(*) = 1 from public.moments), 'F voit le moment de son ami');
select pg_temp.ok(private.moment_file(:E || '/' || :M1 || '/93000000-0000-4000-8000-000000000001.jpg', false), 'F ouvre la photo');
insert into public.moment_likes (moment_id, user_id) values (:M1, :F);
select pg_temp.refuse(format('insert into public.moment_likes (moment_id, user_id) values (%L, %L)', :M1, :F), 'aimer deux fois');
insert into public.moment_comments (moment_id, user_id, body) values (:M1, :F, 'Magnifique');
select pg_temp.refuse(format('insert into public.moment_comments (moment_id, user_id, body) values (%L, %L, ''x'')', :M1, :E), 'commenter au nom d’un autre');
delete from public.moments; select pg_temp.ok((select count(*) = 1 from public.moments), 'supprimer le moment d’un ami : sans effet');
select set_config('test.uid', :H8, false);
select pg_temp.ok((select count(*) = 1 from public.moments), 'H voit aussi le moment');
insert into public.moment_comments (moment_id, user_id, body) values (:M1, :H8, 'Super');
select pg_temp.ok((select count(*) = 2 from public.moment_comments) and (select count(*) = 1 from public.moment_likes), 'H voit toutes les réactions');
select set_config('test.uid', :C, false); select pg_temp.ok((select count(*) = 1 from public.moments) and private.moment_file(:E || '/' || :M1 || '/93000000-0000-4000-8000-000000000001.jpg', false), 'un membre inconnu voit le moment et sa photo');
select set_config('test.uid', :F, false); select pg_temp.ok((select count(*) = 2 from public.moment_comments), 'F voit le commentaire de H');
select set_config('test.uid', :E, false); select pg_temp.ok((select count(*) = 2 from public.moment_comments) and (select count(*) = 1 from public.moment_likes), 'E voit toutes les réactions');
insert into public.moments (id, user_id, video, poster) values ('92000000-0000-4000-8000-000000000002', :E, :E || '/92000000-0000-4000-8000-000000000002/93000000-0000-4000-8000-000000000003.mp4', :E || '/92000000-0000-4000-8000-000000000002/93000000-0000-4000-8000-000000000004.jpg');
select pg_temp.refuse(format('insert into public.moments (user_id, video) values (%L, %L)', :E, :E || '/x.mp4'), 'vidéo sans aperçu');
select pg_temp.refuse(format('insert into public.moments (id, user_id, video, poster) values (''92000000-0000-4000-8000-000000000003'', %L, %L, %L)', :E, :E || '/92000000-0000-4000-8000-000000000003/93000000-0000-4000-8000-000000000005.exe', :E || '/92000000-0000-4000-8000-000000000003/93000000-0000-4000-8000-000000000006.jpg'), 'vidéo d’un format refusé');
select set_config('test.uid', :F, false); select pg_temp.ok(private.moment_file(:E || '/92000000-0000-4000-8000-000000000002/93000000-0000-4000-8000-000000000003.mp4', false), 'F ouvre la vidéo');
select set_config('test.uid', :E, false);
select set_config('test.uid', :G, false);
select pg_temp.ok((select count(*) = 0 from public.moments) and (select count(*) = 0 from public.moment_comments) and (select count(*) = 0 from public.moment_likes), 'bloqué : G ne voit rien');
select pg_temp.ok(not private.moment_file(:E || '/' || :M1 || '/93000000-0000-4000-8000-000000000001.jpg', false), 'G n’ouvre pas la photo');
select pg_temp.refuse(format('insert into public.moment_likes (moment_id, user_id) values (%L, %L)', :M1, :G), 'G aime un moment invisible');
select pg_temp.refuse(format('insert into public.moment_comments (moment_id, user_id, body) values (%L, %L, ''x'')', :M1, :G), 'G commente un moment invisible');
select pg_temp.refuse(format('select public.report(''moment'', %L, ''spam'')', :M1), 'G signale un moment invisible');
select set_config('test.uid', :F, false); select public.report('moment', :M1, 'spam');
select set_config('test.uid', :E, false); delete from public.moment_comments where user_id = :H8;
select pg_temp.ok((select count(*) = 1 from public.moment_comments), 'l’auteur retire un commentaire chez lui');
insert into public.blocks (blocker_id, blocked_id) values (:E, :F);
select set_config('test.uid', :F, false);
select pg_temp.ok((select count(*) = 0 from public.moments) and (select count(*) = 0 from public.moment_comments), 'bloqué : F ne voit plus rien');
select pg_temp.refuse(format('insert into public.moment_comments (moment_id, user_id, body) values (%L, %L, ''x'')', :M1, :F), 'bloqué : F ne commente plus');
reset role; select pg_temp.ok((select count(*) = 1 from public.reports where kind = 'moment'), 'moment signalé');
select pg_temp.ok((select count(*) >= 2 from realtime.messages where event = 'moment'), 'auteur prévenu en direct');
-- Comptes officiels : E a un canal et une boutique, F le suit, G est modérateur.
reset role; delete from public.blocks; insert into private.moderators (user_id) values (:G) on conflict do nothing; set role authenticated;
select set_config('test.uid', :E, false); select public.create_channel('Mairie d’Eli', 'Infos') as oc \gset
select pg_temp.refuse(format('update public.channels set official = ''yes'' where id = %L', :'oc'), 'se déclarer officiel soi-même');
select set_config('test.uid', :F, false); select pg_temp.refuse(format('select public.ask_official(%L)', :'oc'), 'demander pour le canal d’un autre');
select set_config('test.uid', :E, false); select public.ask_official(:'oc');
select pg_temp.ok((select official = 'pending' from public.channel_list('', :'oc') where id = :'oc'), 'demande en cours visible par le propriétaire');
select pg_temp.refuse(format('select public.mod_official(%L, true)', :'oc'), 'le propriétaire s’accorde le statut');
select set_config('test.uid', :F, false);
select pg_temp.ok((select official = 'none' from public.channel_list('', :'oc') where id = :'oc'), 'une demande en cours ne se voit pas des autres');
select set_config('test.uid', :G, false); select pg_temp.ok((select count(*) = 1 from public.mod_officials()), 'le modérateur voit la demande'); select public.mod_official(:'oc', true);
select set_config('test.uid', :F, false); select pg_temp.ok((select count(*) = 1 from public.official_list() where id = :'oc'), 'compte officiel listé');
insert into public.channel_follows (channel_id, user_id) values (:'oc', :F);
update public.channels set shop_id = :'shop' where id = :'oc'; select pg_temp.ok((select shop_id is null from public.official_list() where id = :'oc'), 'F lie une boutique au canal d’un autre : sans effet');
select pg_temp.refuse(format('insert into public.posts (channel_id, title, body) values (%L, ''Faux article'', ''x'')', :'oc'), 'article dans le canal d’un autre');
select set_config('test.uid', :E, false);
update public.channels set shop_id = :'shop' where id = :'oc';
select pg_temp.ok((select shop_id = :'shop'::uuid from public.official_list() where id = :'oc'), 'boutique liée');
select public.create_channel('Autre', null) as oc2 \gset
select set_config('test.uid', :F, false); select public.ask_shop('Chez Fay', null, 'Plats cuisinés maison', 12, 'Oyem', '+24101020304') as fshop \gset
reset role; update public.shops set status = 'yes' where id = :'fshop'; set role authenticated;
select set_config('test.uid', :E, false);
select pg_temp.refuse(format('update public.channels set shop_id = %L where id = %L', :'fshop', :'oc'), 'lier la boutique d’un autre');
insert into public.posts (channel_id, title, body, cover_url) values (:'oc', 'Fermeture lundi', repeat('Texte. ', 1500), :P || :'oc' || '/94000000-0000-4000-8000-000000000001.jpg');
select pg_temp.refuse(format('insert into public.posts (channel_id, title, body, cover_url) values (%L, ''Titre'', ''x'', %L)', :'oc', :P || :'oc2' || '/94000000-0000-4000-8000-000000000001.jpg'), 'couverture d’un autre canal');
select pg_temp.refuse(format('insert into public.posts (channel_id, body, cover_url) values (%L, ''x'', %L)', :'oc', :P || :'oc' || '/94000000-0000-4000-8000-000000000002.jpg'), 'couverture sans titre');
select pg_temp.refuse(format('insert into public.posts (channel_id, body) values (%L, %L)', :'oc', repeat('x', 9000)), 'message trop long sans titre');
insert into public.posts (channel_id, title, body) values (:'oc2', 'Pas officiel', 'x');
select set_config('test.uid', :F, false);
select pg_temp.ok((select count(*) = 1 and min(title) = 'Fermeture lundi' from public.official_feed()), 'F lit l’article du compte suivi');
select pg_temp.ok((select title = 'Fermeture lundi' from public.channel_posts(:'oc') limit 1), 'article dans le canal');
select set_config('test.uid', :E, false); update public.channels set name = 'Mairie officielle' where id = :'oc';
select set_config('test.uid', :F, false); select pg_temp.ok((select count(*) = 0 from public.official_list() where id = :'oc') and (select count(*) = 0 from public.official_feed()), 'renommé : repasse en examen');
reset role;
-- Suppressions de son côté : A et B discutent (conv), E vend à F, Hana supprime son compte.
reset role; delete from public.blocks; insert into public.calls (id, conversation_id, started_by, ended_at) values ('95000000-0000-4000-8000-000000000001', :'conv', :A, now());
set role authenticated; select set_config('test.uid', :A, false);
select count(*) as na from public.messages where conversation_id = :'conv' \gset
select public.hide_message((select id from public.messages where conversation_id = :'conv' order by created_at limit 1));
select pg_temp.ok((select count(*) = :na - 1 from public.messages where conversation_id = :'conv'), 'message supprimé pour moi');
select id as mab from public.messages where conversation_id = :'conv' order by created_at desc limit 1 \gset
select set_config('test.uid', :C, false); select pg_temp.refuse(format('select public.hide_message(%L)', :'mab'), 'C masque un message qu’il ne voit pas');
select set_config('test.uid', :B, false); select count(*) as nb from public.messages where conversation_id = :'conv' \gset
select pg_temp.ok(:nb >= :na, 'B garde le message');
select set_config('test.uid', :A, false); select public.hide_calls(array['95000000-0000-4000-8000-000000000001'::uuid]);
select pg_temp.ok((select count(*) = 0 from public.my_calls() where id = '95000000-0000-4000-8000-000000000001'), 'appel retiré de mon historique');
select set_config('test.uid', :B, false); select pg_temp.ok((select count(*) = 1 from public.my_calls() where id = '95000000-0000-4000-8000-000000000001'), 'B garde l’appel');
select set_config('test.uid', :A, false); select public.clear_conversation(:'conv');
select pg_temp.ok((select count(*) = 0 from public.messages where conversation_id = :'conv') and (select count(*) = 0 from public.my_conversations() where id = :'conv'), 'discussion effacée de mon côté');
select set_config('test.uid', :B, false); select pg_temp.ok((select count(*) = :nb from public.messages where conversation_id = :'conv'), 'B garde tout l’historique');
select pg_temp.refuse('update public.members set cleared_at = null', 'effacer sans passer par la fonction');
insert into public.messages (conversation_id, sender_id, body) values (:'conv', :B, 'Tu es là ?');
select set_config('test.uid', :A, false);
select pg_temp.ok((select count(*) = 1 from public.messages where conversation_id = :'conv') and (select unread = 1 from public.my_conversations() where id = :'conv'), 'la discussion revient avec le nouveau message seulement');
-- Commandes et boutique
select set_config('test.uid', :F, false); select count(*) as nf from public.orders \gset
select public.hide_order(:'ord'); select pg_temp.ok((select count(*) = :nf - 1 from public.orders), 'commande livrée retirée de ma liste');
select set_config('test.uid', :E, false); select pg_temp.ok((select count(*) = 1 from public.orders where id = :'ord'), 'le commerçant la garde');
update public.products set active = true;
select set_config('test.uid', :F, false); select public.place_order('91000000-0000-4000-8000-000000000001', 1, '+22501020304', 'Abidjan') as ord3 \gset
select pg_temp.refuse(format('select public.hide_order(%L)', :'ord3'), 'retirer une commande en cours');
select set_config('test.uid', :E, false);
select pg_temp.refuse('select public.close_shop()', 'fermer la boutique avec une commande en cours');
select public.set_order_status(:'ord3', 'refused'); select pg_temp.refuse(format('delete from public.shops where id = %L', :'shop'), 'effacer la boutique et ses avis'); select public.close_shop();
reset role; select pg_temp.ok((select status = 'closed' from public.shops where owner_id = :E) and not exists (select 1 from public.products where shop_id = :'shop') and exists (select 1 from public.orders where shop_id = :'shop'), 'boutique fermée : articles retirés, commandes gardées');
set role authenticated;
-- Compte
select set_config('test.uid', :H8, false);
select pg_temp.refuse('select public.delete_account(''oui'')', 'supprimer son compte sans confirmer');
select public.delete_account('SUPPRIMER');
reset role;
select pg_temp.ok(not exists (select 1 from auth.users where id = :H8) and not exists (select 1 from public.profiles where id = :H8) and not exists (select 1 from public.members where user_id = :H8), 'compte et données supprimés');
select pg_temp.ok(exists (select 1 from public.conversations where id = :'ch'), 'la discussion reste pour l’autre');
-- Profils publics et abonnements
set role authenticated; select set_config('test.uid', :E, false); insert into public.blocks (blocker_id, blocked_id) values (:E, :G);
select set_config('test.uid', :C, false);
insert into public.follows (follower_id, followee_id) values (:C, :E);
select pg_temp.refuse(format('insert into public.follows (follower_id, followee_id) values (%L, %L)', :A, :E), 'abonner quelqu’un d’autre');
select pg_temp.refuse(format('insert into public.follows (follower_id, followee_id) values (%L, %L)', :C, :C), 'se suivre soi-même');
select pg_temp.ok((select name is not null and followers = 0 and not i_follow from public.public_profile(:A)), 'C voit le profil public de A, un inconnu');
select pg_temp.ok((select count(*) = 2 from public.public_names(array[:A, :E]::uuid[])), 'noms publics des auteurs');
select set_config('test.uid', :G, false);
select pg_temp.refuse(format('insert into public.follows (follower_id, followee_id) values (%L, %L)', :G, :E), 'suivre quelqu’un qui m’a bloqué');
select pg_temp.ok((select count(*) = 0 from public.public_profile(:E)) and (select count(*) = 0 from public.public_names(array[:E]::uuid[])), 'G ne voit pas le profil de E qui l’a bloqué');
select set_config('test.uid', :E, false);
select pg_temp.ok((select follows_me from public.public_profile(:C)) and (select followers = 1 from public.public_profile(:E)), 'E a un abonné, C le suit');
insert into public.blocks (blocker_id, blocked_id) values (:E, :C);
select pg_temp.ok((select followers = 0 from public.public_profile(:E)), 'le blocage retire l’abonnement');
delete from public.blocks where blocker_id = :E and blocked_id = :C;
select set_config('test.uid', :C, false); insert into public.follows (follower_id, followee_id) values (:C, :E);
select set_config('test.uid', :E, false); delete from public.follows where follower_id = :C;
select pg_temp.ok((select followers = 0 from public.public_profile(:E)), 'E retire un abonné');
reset role; set role anon;
select pg_temp.refuse('select * from public.public_names(array[]::uuid[])', 'un visiteur lit les noms');
reset role;
-- Groupes : épingle, rôles, invitation, sondages
set role authenticated; select set_config('test.uid', :A, false);
select public.create_group('Quartier', array[:B]::uuid[]) as grp2 \gset
insert into public.messages (conversation_id, sender_id, body) values (:'grp2', :A, 'Réunion samedi') returning id as gm \gset
select public.pin_message(:'grp2', :'gm');
select pg_temp.ok((select pinned_id = :'gm' from public.conversations where id = :'grp2'), 'un administrateur épingle un message');
select set_config('test.uid', :B, false);
select pg_temp.refuse(format('select public.pin_message(%L, null)', :'grp2'), 'un membre retire l’épingle du groupe');
select pg_temp.refuse(format('select public.set_role(%L, %L, ''admin'')', :'grp2', :B), 'se nommer administrateur');
select pg_temp.refuse(format('select public.group_invite(%L, ''get'')', :'grp2'), 'un membre crée le lien d’invitation');
select pg_temp.refuse(format('update public.conversations set invite_code = %L where id = %L', repeat('a', 32), :'grp2'), 'écrire le code d’invitation directement');
insert into public.poll_votes (message_id, conversation_id, user_id, choice) values (:'gm', :'grp2', :B, 1);
update public.poll_votes set choice = 2 where message_id = :'gm';
select pg_temp.refuse(format('insert into public.poll_votes (message_id, conversation_id, user_id, choice) values (%L, %L, %L, 0)', :'gm', :'grp2', :A), 'voter au nom d’un autre');
select set_config('test.uid', :A, false);
select pg_temp.ok((select count(*) = 1 and min(choice) = 2 from public.poll_votes where message_id = :'gm'), 'A voit le vote changé de B');
select public.set_role(:'grp2', :B, 'admin'); select public.set_role(:'grp2', :A, 'member');
select set_config('test.uid', :B, false);
select pg_temp.refuse(format('select public.set_role(%L, %L, ''member'')', :'grp2', :B), 'retirer le dernier administrateur');
select public.group_invite(:'grp2', 'get') as code \gset
select pg_temp.ok(public.group_invite(:'grp2', 'get') = :'code', 'le lien reste le même');
select set_config('test.uid', :C, false);
select pg_temp.ok((select count(*) = 0 from public.poll_votes) and (select count(*) = 0 from public.conversations where id = :'grp2'), 'C ne voit rien du groupe');
select pg_temp.refuse(format('insert into public.poll_votes (message_id, conversation_id, user_id, choice) values (%L, %L, %L, 0)', :'gm', :'grp2', :C), 'voter hors du groupe');
select pg_temp.ok((select members = 2 and not joined from public.invite_preview(:'code')), 'aperçu du groupe avant de rejoindre');
select pg_temp.ok(public.join_group(:'code') = :'grp2'::uuid, 'le lien mène au groupe');
select pg_temp.ok((select count(*) = 1 from public.conversations where id = :'grp2'), 'C rejoint par le lien');
select pg_temp.refuse('select public.join_group(''00000000000000000000000000000000'')', 'lien inconnu');
select set_config('test.uid', :B, false); select public.group_invite(:'grp2', 'new');
select set_config('test.uid', :G, false);
select pg_temp.refuse(format('select public.join_group(%L)', :'code'), 'ancien lien après changement');
reset role;
-- Messages éphémères et programmés
set role authenticated; select set_config('test.uid', :A, false);
select public.set_ttl(:'conv', 86400);
insert into public.messages (conversation_id, sender_id, body) values (:'conv', :A, 'Éphémère') returning id as eph \gset
select pg_temp.ok((select expires_at between now() + interval '23 hours' and now() + interval '25 hours' from public.messages where id = :'eph'), 'le message reçoit sa date d’effacement');
select pg_temp.refuse('select public.set_ttl(' || quote_literal(:'conv') || ', 60)', 'durée non prévue');
select set_config('test.uid', :C, false);
select pg_temp.refuse(format('select public.set_ttl(%L, 3600)', :'grp2'), 'un membre change la durée du groupe');
select pg_temp.refuse(format('select public.set_ttl(%L, 3600)', :'conv'), 'changer la durée d’une discussion étrangère');
select set_config('test.uid', :A, false); select public.set_ttl(:'conv', null);
insert into public.scheduled_messages (id, conversation_id, sender_id, body, send_at) values ('96000000-0000-4000-8000-000000000001', :'conv', :A, 'Joyeux anniversaire', now() + interval '2 hours');
select pg_temp.refuse(format('insert into public.scheduled_messages (id, conversation_id, sender_id, body, send_at) values (gen_random_uuid(), %L, %L, ''x'', now())', :'conv', :A), 'programmer dans le passé');
select pg_temp.refuse(format('insert into public.scheduled_messages (id, conversation_id, sender_id, body, send_at) values (gen_random_uuid(), %L, %L, ''x'', now() + interval ''40 days'')', :'conv', :A), 'programmer à plus d’un mois');
select pg_temp.refuse(format('update public.scheduled_messages set send_at = now()'), 'avancer un message programmé sans le refaire');
select set_config('test.uid', :B, false);
select pg_temp.ok((select count(*) = 0 from public.scheduled_messages), 'B ne voit pas le message programmé de A');
select set_config('test.uid', :C, false);
select pg_temp.refuse(format('insert into public.scheduled_messages (id, conversation_id, sender_id, body, send_at) values (gen_random_uuid(), %L, %L, ''x'', now() + interval ''1 hour'')', :'conv', :C), 'programmer dans une discussion étrangère');
reset role;
update public.scheduled_messages set send_at = now() - interval '1 second'; update public.messages set expires_at = now() - interval '1 second' where id = :'eph';
select private.tick_messages();
select pg_temp.ok(exists (select 1 from public.messages where id = '96000000-0000-4000-8000-000000000001' and sender_id = :A) and not exists (select 1 from public.scheduled_messages), 'le message programmé part à l’heure');
select pg_temp.ok(not exists (select 1 from public.messages where id = :'eph'), 'le message éphémère disparaît');
-- Boutique : catégories, suivi, avis
set role authenticated; select set_config('test.uid', :F, false);
insert into public.products (id, shop_id, title, price, photos, category) values ('91000000-0000-4000-8000-000000000002', :'fshop', 'Attiéké maison', 1500, array[:P || :'fshop' || '/91000000-0000-4000-8000-0000000000bb.jpg'], 'alimentation');
select pg_temp.refuse(format('update public.products set category = ''armes'' where shop_id = %L', :'fshop'), 'catégorie inconnue');
select set_config('test.uid', :C, false);
select public.place_order('91000000-0000-4000-8000-000000000002', 2, '+22501020304', 'Cocody') as ord4 \gset
select pg_temp.refuse(format('select public.review_order(%L, 5)', :'ord4'), 'noter une commande pas encore livrée');
select pg_temp.refuse(format('select public.ship_order(%L)', :'ord4'), 'le client marque sa commande en route');
select set_config('test.uid', :F, false);
select pg_temp.refuse(format('select public.ship_order(%L)', :'ord4'), 'en route avant d’accepter');
select public.set_order_status(:'ord4', 'accepted'); select public.ship_order(:'ord4', 'Le livreur part à 15 h');
select pg_temp.ok((select accepted_at is not null and shipped_at is not null and seller_note = 'Le livreur part à 15 h' from public.orders where id = :'ord4'), 'commande acceptée puis en route');
select public.set_order_status(:'ord4', 'delivered');
select set_config('test.uid', :C, false);
select pg_temp.ok((select done_at is not null from public.orders where id = :'ord4'), 'le client voit la livraison');
select pg_temp.refuse(format('select public.review_order(%L, 6)', :'ord4'), 'note hors de 1 à 5');
select public.review_order(:'ord4', 4, 'Très bon, livré chaud'); select public.review_order(:'ord4', 5, 'Très bon, livré chaud');
select pg_temp.ok((select count(*) = 1 and min(stars) = 5 and min(shop_id::text) = :'fshop' from public.reviews), 'un seul avis par commande, modifiable');
select pg_temp.refuse('insert into public.reviews (order_id, shop_id, buyer_id, stars) values (gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), 5)', 'écrire un avis sans commande');
select set_config('test.uid', :A, false);
select pg_temp.ok((select stars = 5 and reviews = 1 from public.shop_ratings(array[:'fshop']::uuid[])) and (select count(*) = 1 from public.reviews), 'un autre membre voit la note et l’avis');
select pg_temp.refuse(format('select public.review_order(%L, 1)', :'ord4'), 'noter la commande d’un autre');
select set_config('test.uid', :C, false); delete from public.reviews where order_id = :'ord4';
select pg_temp.ok((select count(*) = 0 from public.reviews), 'le client retire son avis');
reset role;
-- Moments : son et sous-titre
set role authenticated; select set_config('test.uid', :E, false);
insert into public.moments (id, user_id, video, poster, audio, subtitle) values ('92000000-0000-4000-8000-000000000009', :E, :E || '/92000000-0000-4000-8000-000000000009/93000000-0000-4000-8000-000000000011.mp4', :E || '/92000000-0000-4000-8000-000000000009/93000000-0000-4000-8000-000000000012.jpg', :E || '/92000000-0000-4000-8000-000000000009/93000000-0000-4000-8000-000000000013.m4a', 'Coucher de soleil à Assinie');
select pg_temp.refuse(format('insert into public.moments (user_id, body, audio) values (%L, ''Juste du son'', %L)', :E, :E || '/x/y.mp3'), 'un son sans photo ni vidéo');
select pg_temp.refuse(format('insert into public.moments (id, user_id, photos, audio) values (''92000000-0000-4000-8000-000000000010'', %L, array[%L], %L)', :E, :E || '/92000000-0000-4000-8000-000000000010/93000000-0000-4000-8000-000000000014.jpg', :E || '/92000000-0000-4000-8000-000000000010/93000000-0000-4000-8000-000000000015.exe'), 'un son au format refusé');
select set_config('test.uid', :F, false);
select pg_temp.ok(private.moment_file(:E || '/92000000-0000-4000-8000-000000000009/93000000-0000-4000-8000-000000000013.m4a', false), 'F écoute le son du moment');
reset role;
-- ---------- Accord, suspension, stockage (31 décembre) ----------
insert into auth.users (id, raw_user_meta_data, email, email_confirmed_at) select ('d000000' || g || '-0000-4000-8000-000000000001')::uuid, jsonb_build_object('name', 'S' || g), 's' || g || '@test.fr', now() from generate_series(1, 4) g;
\set S1 '''d0000001-0000-4000-8000-000000000001'''
\set S2 '''d0000002-0000-4000-8000-000000000001'''
\set S3 '''d0000003-0000-4000-8000-000000000001'''
\set S4 '''d0000004-0000-4000-8000-000000000001'''
set role authenticated; select set_config('test.uid', :S2, false);
select public.start_direct(:S1) as sd \gset
insert into public.messages (conversation_id, sender_id, body) values (:'sd', :S2, 'Bonjour');
insert into public.blocks (blocker_id, blocked_id) values (:S2, :S4);
select public.save_push('https://fcm.googleapis.com/fcm/send/s2', repeat('B', 87), repeat('a', 22), true);
select set_config('test.uid', :S3, false); select public.save_push('https://fcm.googleapis.com/fcm/send/s3', repeat('B', 87), repeat('a', 22), true);
select set_config('test.uid', :S1, false);
select public.create_group('Inconnus', array[:S2, :S3]::uuid[]) as sg \gset
select public.start_call(:'sg', false) as sc \gset
reset role; select pg_temp.ok((select array_agg(user_id) = array[:S2]::uuid[] from public.push_targets('call', :'sc')), 'l’appel ne notifie que la personne qui avait déjà écrit'); set role authenticated;
select set_config('test.uid', :S3, false);
select pg_temp.ok((select age >= 3600 and live = 1 from public.my_calls() where id = :'sc'), 'ajouté par un inconnu : l’appel ne sonne pas, mais reste visible');
insert into public.messages (conversation_id, sender_id, body) values (:'sg', :S3, 'Ok');
select pg_temp.ok((select age < 45 from public.my_calls() where id = :'sc'), 'après avoir écrit dans le groupe, les appels sonnent');
select pg_temp.refuse('update public.members set agreed = true', 'changer son accord directement');
select set_config('test.uid', :S1, false); select public.leave_call(:'sc'); select public.add_member(:'sg', :S4);
select set_config('test.uid', :S4, false); select public.start_call(:'sg', false) as sc4 \gset
select set_config('test.uid', :S2, false);
select pg_temp.ok((select age >= 3600 from public.my_calls() where id = :'sc4'), 'une personne bloquée ne fait pas sonner par un groupe commun');
select set_config('test.uid', :S4, false); select public.leave_call(:'sc4');
-- Stockage
select set_config('test.uid', :S1, false); select set_config('test.f', :'sg' || '/' || :S1 || '/d1000000-0000-4000-8000-000000000001.bin', false);
select public.start_upload(current_setting('test.f'), 1000, 'application/octet-stream'); select public.end_upload(current_setting('test.f'));
select pg_temp.refuse('select public.start_upload(current_setting(''test.f''), 1000, ''application/octet-stream'')', 'reprendre un envoi retiré');
select pg_temp.refuse('update public.uploads set ended_at = now()', 'libérer la place soi-même');
reset role;
select pg_temp.ok((select ended_at is null from public.uploads where path = current_setting('test.f')) and current_setting('test.f') not in (select public.expired_files()), 'un fichier retiré compte encore, et attend la fin des adresses d’envoi');
select pg_temp.ok(public.upload_size(:S1, current_setting('test.f')) is null, 'un envoi retiré ne peut plus être finalisé en arrière-plan');
update public.uploads set dropped_at = now() - interval '2 hours' where path = current_setting('test.f');
select pg_temp.ok(current_setting('test.f') in (select public.expired_files()), 'le ménage efface ensuite le fichier retiré');
select public.files_removed(array[current_setting('test.f')]);
select pg_temp.ok((select ended_at is not null from public.uploads where path = current_setting('test.f')), 'la place est libérée après effacement');
-- Suspension : le refus doit venir du garde-fou, pas d'une autre erreur.
create function pg_temp.refuse_suspendu(q text, what text) returns void language plpgsql as $$ declare m text; begin
  begin execute q; exception when others then m := sqlerrm; end;
  if m is distinct from 'Votre compte est suspendu' then raise exception 'ECHEC : % (%)', what, coalesce(m, 'accepté'); end if; raise notice 'ok : %', what; end $$;
set role authenticated; select public.create_channel('Canal S1', null) as sk \gset
reset role; insert into private.suspensions (user_id) values (:S1); set role authenticated;
select pg_temp.refuse_suspendu(format('select public.start_call(%L, false)', :'sg'), 'suspendu : appeler');
select pg_temp.refuse_suspendu(format('select public.start_direct(%L)', :S3), 'suspendu : ouvrir une nouvelle discussion');
select pg_temp.ok(public.start_direct(:S2) = :'sd'::uuid, 'suspendu : rouvrir une discussion existante');
select pg_temp.refuse_suspendu('select public.create_channel(''x'', null)', 'suspendu : créer un canal');
select pg_temp.refuse_suspendu(format('update public.channels set name = ''x'' where id = %L', :'sk'), 'suspendu : renommer son canal');
select pg_temp.refuse_suspendu(format('update public.conversations set name = ''x'' where id = %L', :'sg'), 'suspendu : renommer un groupe');
select pg_temp.refuse_suspendu(format('select public.remove_member(%L, %L)', :'sg', :S3), 'suspendu : exclure quelqu’un');
select pg_temp.refuse_suspendu(format('select public.set_role(%L, %L, ''admin'')', :'sg', :S3), 'suspendu : nommer un administrateur');
select pg_temp.refuse_suspendu(format('select public.group_invite(%L, ''get'')', :'sg'), 'suspendu : créer un lien d’invitation');
select pg_temp.refuse_suspendu(format('update public.profiles set name = ''x'' where id = %L', :S1), 'suspendu : changer son profil');
select pg_temp.refuse(format('insert into storage.objects (bucket_id, name) values (''avatars'', %L)', :S1 || '/d2000000-0000-4000-8000-000000000001.jpg'), 'suspendu : déposer une photo');
select set_config('test.uid', :S3, false); select public.start_call(:'sg', false) as sc5 \gset
select set_config('test.uid', :S1, false);
select pg_temp.refuse_suspendu(format('select public.join_call(%L)', :'sc5'), 'suspendu : rejoindre un appel');
select public.leave_call(:'sc5'); select public.mark_read(:'sg');
update public.members set muted = true where conversation_id = :'sg' and user_id = :S1;
select public.remove_member(:'sg', :S1);
select pg_temp.ok(not private.is_member(:'sg'), 'suspendu : refuser un appel, lire, mettre en sourdine et quitter restent possibles');
select public.delete_account('SUPPRIMER');
reset role;
select pg_temp.ok((select until > now() from private.suspended_keys where user_id = :S1) and not exists (select 1 from auth.users where id = :S1), 'suspendu : supprimer son compte reste possible');
insert into auth.users (id, email, email_confirmed_at) values ('d0000005-0000-4000-8000-000000000001', 'S1@test.fr', now());
select pg_temp.ok(not private.active('d0000005-0000-4000-8000-000000000001'), 'se réinscrire avec la même adresse ne lève pas la suspension');
delete from private.suspensions where user_id = 'd0000005-0000-4000-8000-000000000001';
select pg_temp.ok(private.active('d0000005-0000-4000-8000-000000000001') and not exists (select 1 from private.suspended_keys), 'la modération peut rétablir le compte');
-- ---------- Audit, points 5 à 7 ----------
insert into auth.users (id, raw_user_meta_data) select ('e000000' || g || '-0000-4000-8000-000000000001')::uuid, jsonb_build_object('name', 'T' || g, 'avatar_url', case g when 1 then 'https://lh3.googleusercontent.com/a/photo=s96-c' else 'https://pisteur.example/x.png' end) from generate_series(1, 4) g;
\set T1 '''e0000001-0000-4000-8000-000000000001'''
\set T2 '''e0000002-0000-4000-8000-000000000001'''
\set T3 '''e0000003-0000-4000-8000-000000000001'''
\set T4 '''e0000004-0000-4000-8000-000000000001'''
select pg_temp.ok((select avatar_url is not null from public.profiles where id = :T1) and (select avatar_url is null from public.profiles where id = :T2), 'inscription : photo Google gardée, adresse étrangère ignorée');
set role authenticated; select set_config('test.uid', :T2, false);
select pg_temp.refuse(format('update public.profiles set avatar_url = ''https://pisteur.example/x.png'' where id = %L', :T2), 'photo étrangère mise dans ses métadonnées');
select set_config('test.uid', :T1, false); update public.profiles set avatar_url = null where id = :T1; update public.profiles set avatar_url = 'https://lh3.googleusercontent.com/a/photo=s96-c' where id = :T1;
select pg_temp.ok((select avatar_url like 'https://lh3%' from public.profiles where id = :T1), 'remettre sa photo Google');
select public.create_group('Relais', array[:T2, :T3, :T4]::uuid[]) as tg \gset
select public.group_invite(:'tg', 'get') as tc \gset
select pg_temp.refuse('select invite_code from public.conversations', 'lire le lien d’invitation dans la table');
select pg_temp.ok((select count(*) = 1 from (select id, name, avatar_url, pinned_id, ttl from public.conversations where id = :'tg') x), 'le reste du groupe se lit toujours');
select public.remove_member(:'tg', :T4); select set_config('test.uid', :T4, false);
select pg_temp.refuse(format('select public.join_group(%L)', :'tc'), 'revenir avec l’ancien lien après une exclusion');
select set_config('test.uid', :T1, false); select public.group_invite(:'tg', 'get') as tc2 \gset
select set_config('test.uid', :T4, false); select pg_temp.ok(public.join_group(:'tc2') = :'tg'::uuid, 'le nouveau lien fonctionne');
select public.remove_member(:'tg', :T4); select set_config('test.uid', :T1, false);
select pg_temp.ok(public.group_invite(:'tg', 'get') = :'tc2', 'un départ volontaire ne change pas le lien');
select public.delete_account('SUPPRIMER'); reset role;
select pg_temp.ok((select count(*) = 2 and count(*) filter (where role = 'admin') = 1 from public.members where conversation_id = :'tg'), 'administrateur supprimé : un membre prend la suite');
set role authenticated; select set_config('test.uid', :T2, false); select public.delete_account('SUPPRIMER'); select set_config('test.uid', :T3, false); select public.delete_account('SUPPRIMER'); reset role;
select pg_temp.ok(not exists (select 1 from public.conversations where id = :'tg'), 'dernier compte supprimé : le groupe disparaît');

-- ---------- Fin de l'audit ----------
\set U1 '''c1100000-0000-4000-8000-000000000001'''
\set U2 '''c1200000-0000-4000-8000-000000000002'''
\set U3 '''c1300000-0000-4000-8000-000000000003'''
reset role; insert into auth.users (id, raw_user_meta_data) values (:U1, '{"full_name":"Ulla"}'), (:U2, '{"full_name":"Uma"}'), (:U3, '{"full_name":"Ugo"}'); delete from storage.objects;
-- Stockage
set role authenticated; select set_config('test.uid', :U1, false);
insert into storage.objects (bucket_id, name) values ('moments', :U1 || '/c2000000-0000-4000-8000-000000000001/c3000000-0000-4000-8000-000000000001.jpg'); select public.storage_check();
reset role; update storage.objects set metadata = '{"size": 209715201}'; set role authenticated;
select pg_temp.refuse(format('insert into storage.objects (bucket_id, name) values (''moments'', %L)', :U1 || '/c2000000-0000-4000-8000-000000000001/c3000000-0000-4000-8000-000000000002.jpg'), 'plus de 200 Mo par jour');
select pg_temp.refuse('select public.storage_check()', 'l’application sait que la limite du jour est atteinte');
select set_config('test.uid', :U2, false); insert into storage.objects (bucket_id, name) values ('moments', :U2 || '/c2000000-0000-4000-8000-000000000002/c3000000-0000-4000-8000-000000000003.jpg');
reset role; select pg_temp.ok((select count(*) = 2 from storage.objects), 'la limite de l’un ne bloque pas l’autre');
update storage.objects set metadata = '{"size": 500000000}', created_at = now() - interval '2 days'; set role authenticated;
select pg_temp.refuse(format('insert into storage.objects (bucket_id, name) values (''moments'', %L)', :U2 || '/c2000000-0000-4000-8000-000000000002/c3000000-0000-4000-8000-000000000004.jpg'), 'stockage plein');
select pg_temp.refuse('select public.stale_moments()', 'un membre lance le ménage des moments');
reset role; insert into public.moments (id, user_id, photos) values ('c2000000-0000-4000-8000-000000000001', :U1, array[:U1 || '/c2000000-0000-4000-8000-000000000001/c3000000-0000-4000-8000-000000000001.jpg']);
insert into storage.objects (bucket_id, name) values ('moments', :U2 || '/c2000000-0000-4000-8000-000000000002/c3000000-0000-4000-8000-000000000005.jpg');
select pg_temp.ok((select array_agg(f) = array[:U2 || '/c2000000-0000-4000-8000-000000000002/c3000000-0000-4000-8000-000000000003.jpg'] from public.stale_moments() f), 'ménage : seulement les fichiers anciens qu’aucun moment n’utilise');
delete from storage.objects;
-- Boutique : U1 vend, U2 achète
insert into public.shops (owner_id, name, status) values (:U1, 'Chez Ulla', 'yes') returning id as us \gset
insert into public.products (id, shop_id, title, price, photos) values ('c4000000-0000-4000-8000-000000000001', :'us', 'Panier', 1000, array[:P || :'us' || '/c4000000-0000-4000-8000-0000000000aa.jpg']);
set role authenticated; select set_config('test.uid', :U2, false);
select public.place_order('c4000000-0000-4000-8000-000000000001', 1, '+22501020304', 'Cocody') as o1 \gset
select public.place_order('c4000000-0000-4000-8000-000000000001', 1, '+22501020304', 'Cocody') as o2 \gset
select public.place_order('c4000000-0000-4000-8000-000000000001', 1, '+22501020304', 'Cocody') as o3 \gset
select pg_temp.refuse(format('select public.set_order_status(%L, ''delivered'')', :'o1'), 'confirmer la réception d’une commande pas encore acceptée');
select set_config('test.uid', :U1, false); select public.set_order_status(x::uuid, 'accepted') from unnest(array[:'o1', :'o2']) x; select public.set_order_status(:'o3', 'refused');
select set_config('test.uid', :U3, false); select pg_temp.refuse(format('select public.set_order_status(%L, ''delivered'')', :'o1'), 'un autre membre confirme la réception');
select set_config('test.uid', :U2, false); select public.set_order_status(:'o1', 'delivered'); select public.review_order(:'o1', 5);
select pg_temp.ok((select status = 'delivered' from public.orders where id = :'o1'), 'le client confirme la réception et donne son avis');
select pg_temp.refuse(format('select public.review_order(%L, 1)', :'o2'), 'avis sur une commande acceptée à l’instant');
select pg_temp.refuse(format('select public.review_order(%L, 1)', :'o3'), 'avis sur une commande refusée d’emblée');
reset role; update public.orders set accepted_at = now() - interval '8 days' where id = :'o2'; set role authenticated; select public.review_order(:'o2', 1, 'Jamais reçue');
select pg_temp.ok((select count(*) = 2 from public.reviews where shop_id = :'us'), 'commande sans suite depuis une semaine : avis possible');
select set_config('test.uid', :U1, false); select public.set_order_status(:'o2', 'refused'); select public.close_shop();
select pg_temp.refuse('insert into public.products (shop_id, title, price, photos) select id, ''Panier'', 1, array[''x''] from public.shops where owner_id = auth.uid()', 'vendre dans une boutique fermée');
select pg_temp.ok(public.ask_shop('Chez Ulla 2', null, 'Paniers tressés à la main', 5, 'Abidjan', '+22501020304') = :'us'::uuid, 'rouvrir reprend la même boutique');
select public.close_shop(); select pg_temp.ok((select status = 'closed' from public.shops where id = :'us'), 'demande retirée : la boutique reste fermée, avec ses avis');
reset role; update public.shops set status = 'yes' where id = :'us'; set role authenticated; select set_config('test.uid', :U3, false);
select pg_temp.ok((select reviews = 2 and stars = 3 from public.shop_ratings(array[:'us']::uuid[])), 'les avis reviennent à la réouverture');
select pg_temp.refuse('select public.close_shop()', 'fermer une boutique qu’on n’a pas');
-- Compte officiel
select public.create_channel('Mairie', 'Annonces') as um \gset
reset role; update public.channels set official = 'yes' where id = :'um'; set role authenticated;
update public.channels set name = 'Mairie', description = 'Annonces' where id = :'um'; select pg_temp.ok((select official = 'yes' from public.channel_list('', :'um') where id = :'um'), 'enregistrer sans rien changer garde le badge');
update public.channels set description = 'Gagnez de l’argent' where id = :'um'; select pg_temp.ok((select official = 'pending' from public.channel_list('', :'um') where id = :'um'), 'nouvelle description : repasse en examen');
reset role; update public.channels set official = 'yes' where id = :'um'; update public.channels set avatar_url = :P || :'um' || '/c4000000-0000-4000-8000-0000000000ab.jpg' where id = :'um';
select pg_temp.ok((select official = 'pending' from public.channels where id = :'um'), 'nouvelle photo : repasse en examen');
-- Message programmé refusé
set role authenticated; select set_config('test.uid', :U1, false); select public.start_direct(:U2) as uc \gset
insert into public.messages (conversation_id, sender_id, body) values (:'uc', :U1, 'Bonjour');
insert into public.scheduled_messages (id, conversation_id, sender_id, body, send_at) values ('c5000000-0000-4000-8000-000000000001', :'uc', :U1, 'À demain', now() + interval '1 hour');
select pg_temp.refuse('update public.scheduled_messages set failed_at = now()', 'déclarer soi-même un échec');
reset role; insert into public.blocks (blocker_id, blocked_id) values (:U2, :U1); update public.scheduled_messages set send_at = now() - interval '1 second'; delete from realtime.messages; select private.tick_messages(); select private.tick_messages();
select pg_temp.ok((select failed_at is not null and body = 'À demain' from public.scheduled_messages where id = 'c5000000-0000-4000-8000-000000000001') and (select count(*) = 1 from realtime.messages where event = 'programme' and topic = 'user:' || :U1), 'message programmé refusé : gardé, auteur prévenu une seule fois');
insert into public.push_subs (user_id, endpoint, p256dh, auth) values (:U1, 'https://fcm.googleapis.com/u1', repeat('x', 87), repeat('y', 22));
select pg_temp.ok((select title = 'Message programmé non envoyé' from public.order_targets('c5000000-0000-4000-8000-000000000001')), 'et prévenu par notification');
delete from public.blocks where blocked_id = :U1; update public.scheduled_messages set failed_at = now() - interval '31 days'; select private.tick_messages();
select pg_temp.ok(not exists (select 1 from public.scheduled_messages where sender_id = :U1), 'effacé après trente jours');
-- Une seule discussion
set role authenticated; select set_config('test.uid', :U2, false);
select pg_temp.ok((select count(*) = 1 and bool_and(a = b) from public.my_conversation(:'uc') a join public.my_conversations() b on b.id = a.id), 'une discussion relue seule est identique à la liste');
reset role; delete from realtime.messages; set role authenticated; select public.mark_read(:'uc'); reset role;
select pg_temp.ok((select count(*) = 2 and bool_and(payload ->> 'read' = :U2 and payload ->> 'at' is not null) from realtime.messages where event = 'members'), 'une lecture dit qui a lu, sans tout recharger');
set role authenticated; select set_config('test.uid', :U3, false); select pg_temp.ok((select count(*) = 0 from public.my_conversation(:'uc')), 'une discussion étrangère ne se lit pas');

-- ---------- Message reçu ----------
reset role; insert into public.messages (conversation_id, sender_id, body, created_at) values (:'uc', :U1, 'Tu es là ?', clock_timestamp()); update public.members set last_read_at = now() - interval '1 hour', received_at = now() - interval '1 hour' where conversation_id = :'uc'; delete from realtime.messages;
set role authenticated; select set_config('test.uid', :U1, false); select public.mark_received(); reset role;
select pg_temp.ok((select received_at < now() - interval '30 minutes' from public.members where conversation_id = :'uc' and user_id = :U2), 'l’expéditeur ne peut pas déclarer reçu à la place de l’autre');
delete from realtime.messages; set role authenticated; select set_config('test.uid', :U2, false); select public.mark_received();
select pg_temp.refuse('update public.members set received_at = now()', 'écrire la date de réception à la main');
reset role; select pg_temp.ok((select received_at > now() - interval '1 minute' and last_read_at < now() - interval '30 minutes' from public.members where conversation_id = :'uc' and user_id = :U2), 'reçu, mais pas encore lu');
select pg_temp.ok((select count(*) = 1 and bool_and((payload ->> 'got')::timestamptz > (payload ->> 'at')::timestamptz) from realtime.messages where event = 'members' and topic = 'user:' || :U1), 'l’expéditeur est prévenu de la réception');
delete from realtime.messages; set role authenticated; select pg_sleep(0.01); select public.mark_received(); reset role; select pg_temp.ok((select count(*) = 0 from realtime.messages), 'rien de nouveau : rien n’est écrit ni envoyé');
