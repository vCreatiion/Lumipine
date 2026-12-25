-- Lumipine clip hub. Paste all of this into Supabase > SQL Editor and press Run. Safe to run again.
-- People join without an account, so the rules below decide what anyone can do. The app cannot get around them.

create table if not exists public.hub_people (
  id uuid primary key default auth.uid() references auth.users on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 24 and name !~ '[<>[:cntrl:]]'),
  pic text check (pic is null or (char_length(pic) < 30000 and pic ~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$')),
  trusted boolean not null default false,
  banned boolean not null default false,
  owner boolean not null default false,
  at timestamptz not null default now()
);
create unique index if not exists hub_people_name on public.hub_people (lower(btrim(name)));

create table if not exists public.hub_clips (
  id uuid primary key default gen_random_uuid(),
  person uuid not null default auth.uid() references public.hub_people on delete cascade,
  title text not null check (char_length(btrim(title)) between 2 and 80),
  game text not null default '' check (char_length(game) <= 40),
  about text not null default '' check (char_length(about) <= 240),
  link text check (link is null or (char_length(link) < 300 and link ~ '^https://(www\.youtube\.com/watch\?v=[A-Za-z0-9_-]{11}|clips\.twitch\.tv/[A-Za-z0-9_-]+|medal\.tv/clip/[A-Za-z0-9_-]+|streamable\.com/[a-z0-9]+|www\.tiktok\.com/player/v1/[0-9]+)$')),
  file text check (file is null or file ~ '^[0-9a-f-]{36}/[0-9a-z]{6,40}\.(webm|mp4)$'),
  thumb text check (thumb is null or (char_length(thumb) < 60000 and thumb ~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$')),
  secs integer not null default 0 check (secs between 0 and 36000),
  ok boolean not null default false,
  hidden boolean not null default false,
  likes integer not null default 0,
  talk integer not null default 0,
  at timestamptz not null default now(),
  check ((link is null) <> (file is null))
);
create index if not exists hub_clips_new on public.hub_clips (at desc);
create index if not exists hub_clips_top on public.hub_clips (likes desc, at desc);

create table if not exists public.hub_likes (
  clip uuid not null references public.hub_clips on delete cascade,
  person uuid not null default auth.uid() references public.hub_people on delete cascade,
  at timestamptz not null default now(), primary key (clip, person)
);
create table if not exists public.hub_comments (
  id uuid primary key default gen_random_uuid(),
  clip uuid not null references public.hub_clips on delete cascade,
  person uuid not null default auth.uid() references public.hub_people on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 300),
  hidden boolean not null default false, at timestamptz not null default now()
);
create index if not exists hub_comments_clip on public.hub_comments (clip, at);
create table if not exists public.hub_reports (
  id bigint generated always as identity primary key,
  clip uuid references public.hub_clips on delete cascade, comment uuid references public.hub_comments on delete cascade,
  person uuid not null references public.hub_people on delete cascade, why text not null default '' check (char_length(why) <= 200), at timestamptz not null default now(),
  check ((clip is null) <> (comment is null)), unique (clip, person), unique (comment, person)
);
create table if not exists public.hub_rules (id integer primary key default 1 check (id = 1), check_first boolean not null default true);
insert into public.hub_rules default values on conflict do nothing;

-- who am I
create or replace function public.hub_owner() returns boolean language sql stable security definer set search_path = '' as $$ select exists (select 1 from public.hub_people where id = auth.uid() and owner) $$;
create or replace function public.hub_active() returns boolean language sql stable security definer set search_path = '' as $$ select exists (select 1 from public.hub_people where id = auth.uid() and not banned) $$;
create or replace function public.hub_seen(c uuid) returns boolean language sql stable security definer set search_path = '' as $$ select exists (select 1 from public.hub_clips where id = c and ok and not hidden) $$;

-- a first clip waits for the owner; after that the person is trusted. Also keeps anyone from flooding the feed.
create or replace function public.hub_new_clip() returns trigger language plpgsql security definer set search_path = '' as $$
declare p public.hub_people; begin
  new.person := auth.uid(); select * into p from public.hub_people where id = new.person; new.likes := 0; new.talk := 0; new.hidden := false; new.at := now();
  if new.file is not null and split_part(new.file, '/', 1) <> new.person::text then raise exception 'not your file'; end if;
  if not p.owner and (select count(*) from public.hub_clips where person = new.person and at > now() - interval '1 day') >= 6 then raise exception 'slow_down'; end if;
  new.ok := p.owner or p.trusted or not (select check_first from public.hub_rules where id = 1); return new; end $$;
drop trigger if exists hub_new_clip on public.hub_clips; create trigger hub_new_clip before insert on public.hub_clips for each row execute function public.hub_new_clip();
create or replace function public.hub_new_comment() returns trigger language plpgsql security definer set search_path = '' as $$ begin
  new.person := auth.uid(); new.hidden := false; new.at := now();
  if (select count(*) from public.hub_comments where person = new.person and at > now() - interval '10 minutes') >= 15 then raise exception 'slow_down'; end if; return new; end $$;
drop trigger if exists hub_new_comment on public.hub_comments; create trigger hub_new_comment before insert on public.hub_comments for each row execute function public.hub_new_comment();
create or replace function public.hub_count() returns trigger language plpgsql security definer set search_path = '' as $$ declare c uuid := coalesce(new.clip, old.clip); begin
  if tg_table_name = 'hub_likes' then update public.hub_clips set likes = (select count(*) from public.hub_likes where clip = c) where id = c;
  else update public.hub_clips set talk = (select count(*) from public.hub_comments where clip = c and not hidden) where id = c; end if; return null; end $$;
drop trigger if exists hub_count_likes on public.hub_likes; create trigger hub_count_likes after insert or delete on public.hub_likes for each row execute function public.hub_count();
drop trigger if exists hub_count_talk on public.hub_comments; create trigger hub_count_talk after insert or delete or update of hidden on public.hub_comments for each row execute function public.hub_count();

-- things the app can ask for
create or replace function public.hub_report(c uuid, m uuid, reason text) returns void language plpgsql security definer set search_path = '' as $$ begin
  if not public.hub_active() then raise exception 'join first'; end if;
  insert into public.hub_reports (clip, comment, person, why) values (c, m, auth.uid(), left(coalesce(reason, ''), 200)) on conflict do nothing;
  if c is not null and (select count(*) from public.hub_reports where clip = c) >= 3 then update public.hub_clips set hidden = true where id = c; end if;
  if m is not null and (select count(*) from public.hub_reports where comment = m) >= 3 then update public.hub_comments set hidden = true where id = m; end if; end $$;
create or replace function public.hub_judge(c uuid, yes boolean) returns void language plpgsql security definer set search_path = '' as $$ begin
  if not public.hub_owner() then raise exception 'owner only'; end if;
  if yes then update public.hub_clips set ok = true, hidden = false where id = c; update public.hub_people set trusted = true where id = (select person from public.hub_clips where id = c); delete from public.hub_reports where clip = c;
  else delete from public.hub_clips where id = c; end if; end $$;
create or replace function public.hub_ban(who uuid) returns void language plpgsql security definer set search_path = '' as $$ begin
  if not public.hub_owner() then raise exception 'owner only'; end if; update public.hub_people set banned = true, trusted = false where id = who and not owner;
  delete from public.hub_clips where person = who; delete from public.hub_comments where person = who; end $$;
create or replace function public.hub_rule(first boolean) returns void language plpgsql security definer set search_path = '' as $$ begin
  if not public.hub_owner() then raise exception 'owner only'; end if; update public.hub_rules set check_first = first where id = 1; end $$;
-- run this by hand once, after joining in the app:  select make_owner('YourName');
create or replace function public.make_owner(who text) returns text language plpgsql security definer set search_path = '' as $$ begin
  update public.hub_people set owner = true, trusted = true where lower(btrim(name)) = lower(btrim(who)); if not found then return 'Nobody has joined with that name yet.'; end if; return who || ' is now the owner.'; end $$;

-- a random handful for the feed
create or replace view public.hub_random with (security_invoker = true) as select * from public.hub_clips where ok and not hidden order by random();

-- who may read and write what
alter table public.hub_people enable row level security; alter table public.hub_clips enable row level security; alter table public.hub_likes enable row level security; alter table public.hub_comments enable row level security; alter table public.hub_reports enable row level security; alter table public.hub_rules enable row level security;
do $$ declare r record; begin for r in select policyname, tablename from pg_policies where schemaname = 'public' and tablename like 'hub\_%' loop execute format('drop policy %I on public.%I', r.policyname, r.tablename); end loop; end $$;
create policy see on public.hub_people for select using (true);
create policy join_in on public.hub_people for insert to authenticated with check (id = auth.uid());
create policy edit_me on public.hub_people for update to authenticated using (id = auth.uid() and not banned) with check (id = auth.uid());
create policy see on public.hub_clips for select using ((ok and not hidden) or person = auth.uid() or public.hub_owner());
create policy post on public.hub_clips for insert to authenticated with check (person = auth.uid() and public.hub_active());
create policy take_down on public.hub_clips for delete to authenticated using (person = auth.uid() or public.hub_owner());
create policy see on public.hub_likes for select to authenticated using (person = auth.uid());
create policy like_it on public.hub_likes for insert to authenticated with check (person = auth.uid() and public.hub_active() and public.hub_seen(clip));
create policy unlike on public.hub_likes for delete to authenticated using (person = auth.uid());
create policy see on public.hub_comments for select using ((not hidden and public.hub_seen(clip)) or person = auth.uid() or public.hub_owner());
create policy talk on public.hub_comments for insert to authenticated with check (person = auth.uid() and public.hub_active() and public.hub_seen(clip));
create policy take_back on public.hub_comments for delete to authenticated using (person = auth.uid() or public.hub_owner());
create policy see on public.hub_reports for select to authenticated using (public.hub_owner());
create policy see on public.hub_rules for select using (true);

revoke all on public.hub_people, public.hub_clips, public.hub_likes, public.hub_comments, public.hub_reports, public.hub_rules, public.hub_random from anon, authenticated;
grant select on public.hub_people, public.hub_clips, public.hub_comments, public.hub_rules, public.hub_random to anon, authenticated; grant select on public.hub_likes, public.hub_reports to authenticated;
grant insert (name, pic), update (name, pic) on public.hub_people to authenticated;
grant insert (title, game, about, link, file, thumb, secs) on public.hub_clips to authenticated;
grant insert (clip) on public.hub_likes to authenticated; grant insert (clip, body) on public.hub_comments to authenticated;
grant delete on public.hub_clips, public.hub_likes, public.hub_comments to authenticated;
revoke execute on function public.make_owner(text), public.hub_report(uuid, uuid, text), public.hub_judge(uuid, boolean), public.hub_ban(uuid), public.hub_rule(boolean) from public, anon, authenticated;
grant execute on function public.hub_report(uuid, uuid, text), public.hub_judge(uuid, boolean), public.hub_ban(uuid), public.hub_rule(boolean) to authenticated;

-- short clips people upload: 12 MB each, only into their own folder
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('hub-clips', 'hub-clips', true, 12582912, array['video/webm', 'video/mp4'])
  on conflict (id) do update set public = true, file_size_limit = 12582912, allowed_mime_types = array['video/webm', 'video/mp4'];
create or replace function public.hub_room() returns boolean language sql stable security definer set search_path = '' as $$ select (select count(*) from storage.objects where bucket_id = 'hub-clips' and owner_id = auth.uid()::text and created_at > now() - interval '1 day') < 6 $$;
drop policy if exists hub_upload on storage.objects; drop policy if exists hub_erase on storage.objects; drop policy if exists hub_find on storage.objects;
create policy hub_upload on storage.objects for insert to authenticated with check (bucket_id = 'hub-clips' and (storage.foldername(name))[1] = auth.uid()::text and public.hub_active() and public.hub_room());
create policy hub_find on storage.objects for select to authenticated using (bucket_id = 'hub-clips' and ((storage.foldername(name))[1] = auth.uid()::text or public.hub_owner()));
create policy hub_erase on storage.objects for delete to authenticated using (bucket_id = 'hub-clips' and ((storage.foldername(name))[1] = auth.uid()::text or public.hub_owner()));
