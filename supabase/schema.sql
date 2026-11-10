-- Supabase > SQL Editor'de bir kez çalıştırın.
-- Zaman damgaları istemcideki ISO metinleriyle birebir karşılaştırılabilsin diye text tutuluyor;
-- eşitleme imleci olarak sadece server_updated_at (sunucu saati) kullanılıyor.

create table if not exists public.tags (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  subtasks jsonb not null default '[]',
  updated_at text not null,
  deleted boolean not null default false,
  server_updated_at timestamptz not null default clock_timestamp()
);

create table if not exists public.tasks (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null,
  notes text not null default '',
  priority smallint not null default 0,
  due_date text,
  due_time text,
  reminder integer,
  recurrence text,
  tag_id uuid,
  next_id uuid,
  subtasks jsonb not null default '[]',
  completed_at text,
  position double precision not null default 0,
  created_at text not null,
  updated_at text not null,
  deleted boolean not null default false,
  server_updated_at timestamptz not null default clock_timestamp()
);

create index if not exists tasks_user_sync on public.tasks (user_id, server_updated_at);
create index if not exists tags_user_sync on public.tags (user_id, server_updated_at);

create or replace function public.touch_server_updated_at() returns trigger
language plpgsql as $$
begin
  new.server_updated_at := clock_timestamp();
  return new;
end $$;

drop trigger if exists tasks_touch on public.tasks;
create trigger tasks_touch before insert or update on public.tasks
  for each row execute function public.touch_server_updated_at();

drop trigger if exists tags_touch on public.tags;
create trigger tags_touch before insert or update on public.tags
  for each row execute function public.touch_server_updated_at();

alter table public.tasks enable row level security;
alter table public.tags enable row level security;

drop policy if exists "own tasks" on public.tasks;
create policy "own tasks" on public.tasks for all
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "own tags" on public.tags;
create policy "own tags" on public.tags for all
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- v2: görev istatistikleri için seri kimliği (şemayı daha önce çalıştırdıysan sadece bu satır yeterli)
alter table public.tasks add column if not exists series_id uuid;

-- v3: çalışma setleri ve gün notları (şemayı daha önce çalıştırdıysan sadece bu bölümü çalıştır)
create table if not exists public.focus_sessions (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day text not null,
  started_at text not null,
  ended_at text not null,
  break_sec integer not null default 0,
  updated_at text not null,
  deleted boolean not null default false,
  server_updated_at timestamptz not null default clock_timestamp()
);

create table if not exists public.day_notes (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day text not null,
  body text not null default '',
  updated_at text not null,
  deleted boolean not null default false,
  server_updated_at timestamptz not null default clock_timestamp(),
  primary key (user_id, day)
);

create index if not exists focus_user_sync on public.focus_sessions (user_id, server_updated_at);
create index if not exists notes_user_sync on public.day_notes (user_id, server_updated_at);

drop trigger if exists focus_touch on public.focus_sessions;
create trigger focus_touch before insert or update on public.focus_sessions
  for each row execute function public.touch_server_updated_at();

drop trigger if exists notes_touch on public.day_notes;
create trigger notes_touch before insert or update on public.day_notes
  for each row execute function public.touch_server_updated_at();

alter table public.focus_sessions enable row level security;
alter table public.day_notes enable row level security;

drop policy if exists "own focus" on public.focus_sessions;
create policy "own focus" on public.focus_sessions for all
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "own notes" on public.day_notes;
create policy "own notes" on public.day_notes for all
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- v4: çalışma setine kısa not (şemayı daha önce çalıştırdıysan sadece bu satırı çalıştır)
alter table public.focus_sessions add column if not exists note text not null default '';
