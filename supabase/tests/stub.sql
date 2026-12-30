-- Imite le strict nécessaire de Supabase pour tester sur un PostgreSQL ordinaire. Ne jamais appliquer au vrai projet.
create role anon; create role authenticated; create role service_role;
create schema auth; create schema realtime;
create table auth.users (id uuid primary key, raw_user_meta_data jsonb default '{}', email text, email_confirmed_at timestamptz, phone text, phone_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
create table realtime.messages (payload jsonb, event text, topic text, private boolean, extension text default 'broadcast');
alter table realtime.messages enable row level security;
create function realtime.topic() returns text language sql stable as $$ select nullif(current_setting('test.topic', true), '') $$;
create function realtime.send(payload jsonb, event text, topic text, private boolean) returns void language sql security definer as $$ insert into realtime.messages values ($1, $2, $3, $4) $$;
grant usage on schema auth, realtime, public to anon, authenticated;
grant select, insert on realtime.messages to authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (bucket_id text, name text, owner_id text default auth.uid()::text, created_at timestamptz default now(), metadata jsonb);
alter table storage.objects enable row level security;
grant usage on schema storage to anon, authenticated;
grant all on storage.objects to anon, authenticated;
