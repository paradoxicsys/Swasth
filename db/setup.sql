-- Swasth accounts. Paste once into Supabase > SQL Editor. Safe to run again.
-- One row for each person. The rules below let people reach only their own.

create table if not exists public.profiles (
  id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  data jsonb not null default '{}'::jsonb check (octet_length(data::text) < 200000),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.profiles force row level security;

drop policy if exists "read own" on public.profiles;
drop policy if exists "add own" on public.profiles;
drop policy if exists "change own" on public.profiles;
create policy "read own" on public.profiles for select to authenticated using ((select auth.uid()) = id);
create policy "add own" on public.profiles for insert to authenticated with check ((select auth.uid()) = id);
create policy "change own" on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- People who are not logged in get nothing at all.
revoke all on public.profiles from anon, authenticated;
grant select, insert, update on public.profiles to authenticated;

-- Deleting an account removes the login, and the row above goes with it. It can only ever delete the caller.
create or replace function public.delete_me() returns void
  language sql security definer set search_path = ''
  as $$ delete from auth.users where id = (select auth.uid()) $$;
revoke all on function public.delete_me() from public, anon;
grant execute on function public.delete_me() to authenticated;
