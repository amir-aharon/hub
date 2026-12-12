-- drums: facts only (skills, steps, sessions, monthly cycles, songs). Rules and views follow.

create schema if not exists drums;

create table drums.skills (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  category text not null check (category in ('technique', 'coordination', 'time_feel')),
  state text not null default 'backlog' check (state in ('backlog', 'in_progress', 'done', 'passed_on')),
  done_on date,
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

create table drums.skill_steps (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  skill_id bigint not null references drums.skills(id) on delete cascade,
  position int not null check (position >= 1),
  title text not null check (length(trim(title)) > 0),
  created_at timestamptz not null default now(),
  constraint skill_steps_position_key unique (skill_id, position) deferrable initially deferred
);

create table drums.sessions (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  played_on date not null,
  skill_id bigint not null references drums.skills(id) on delete cascade,
  step_id bigint references drums.skill_steps(id) on delete restrict,
  minutes int not null check (minutes between 1 and 600),
  note text,
  created_at timestamptz not null default now()
);
create index on drums.sessions (user_id, played_on);
create index on drums.sessions (skill_id, played_on);

create table drums.cycles (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  label_month date not null check (extract(day from label_month) = 1),
  started_on date not null,
  reviewed_on date,
  created_at timestamptz not null default now(),
  unique (user_id, label_month)
);
create unique index cycles_one_open on drums.cycles (user_id) where reviewed_on is null;

create table drums.cycle_skills (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  cycle_id bigint not null references drums.cycles(id) on delete cascade,
  skill_id bigint not null references drums.skills(id) on delete cascade,
  outcome text check (outcome in ('done', 'extended', 'backlog')),
  created_at timestamptz not null default now(),
  unique (cycle_id, skill_id)
);

create table drums.songs (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (length(trim(title)) > 0),
  artist text,
  created_at timestamptz not null default now()
);

create table drums.song_skills (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  song_id bigint not null references drums.songs(id) on delete cascade,
  skill_id bigint not null references drums.skills(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (song_id, skill_id)
);

alter table drums.skills enable row level security;
alter table drums.skill_steps enable row level security;
alter table drums.sessions enable row level security;
alter table drums.cycles enable row level security;
alter table drums.cycle_skills enable row level security;
alter table drums.songs enable row level security;
alter table drums.song_skills enable row level security;

create policy "own rows" on drums.skills for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own rows" on drums.skill_steps for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own rows" on drums.sessions for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own rows" on drums.cycles for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own rows" on drums.cycle_skills for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own rows" on drums.songs for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own rows" on drums.song_skills for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

grant usage on schema drums to authenticated, service_role;
grant select, insert, update, delete on all tables in schema drums to authenticated, service_role;
grant usage, select on all sequences in schema drums to authenticated, service_role;
