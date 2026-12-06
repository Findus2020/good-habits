-- Good Habits: Datenbank-Schema für Supabase.
-- Einmalig im Supabase-Dashboard unter "SQL Editor" einfügen und auf "Run" klicken.

create table if not exists public.habits (
  id            uuid primary key,
  user_id       uuid not null default auth.uid() references auth.users on delete cascade,
  name          text not null,
  sort_order    integer not null default 0,
  start_date    date not null,
  archived_date date,
  updated_at    timestamptz not null default now()
);

create table if not exists public.checks (
  habit_id   uuid not null references public.habits(id) on delete cascade,
  day        date not null,
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  done       boolean not null default true,  -- true = erledigt, false = nicht geschafft; keine Zeile = offen
  updated_at timestamptz not null default now(),
  primary key (habit_id, day)
);

create index if not exists checks_user_idx on public.checks (user_id);
create index if not exists habits_user_idx on public.habits (user_id);

-- Angemeldete Nutzer dürfen über die API auf die Tabellen zugreifen (nicht anonyme).
grant select, insert, update, delete on public.habits, public.checks to authenticated;

-- Jede Person sieht und ändert nur ihre eigenen Daten.
alter table public.habits enable row level security;
alter table public.checks enable row level security;

drop policy if exists "own habits" on public.habits;
create policy "own habits" on public.habits
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "own checks" on public.checks;
create policy "own checks" on public.checks
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
