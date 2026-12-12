-- nutrition: facts only (what happened). KPIs are views in later migrations.

create schema if not exists nutrition;

create table nutrition.products (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  aliases text[] not null default '{}',
  kcal_per_serving numeric not null,
  protein_g_per_serving numeric not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

create table nutrition.food_entries (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  eaten_on date not null,
  logged_at timestamptz not null default now(),
  description text not null,
  product_id bigint references nutrition.products(id) on delete set null,
  servings numeric not null default 1,
  kcal_low numeric not null,
  kcal_high numeric not null,
  protein_g numeric not null default 0,
  kind text not null check (kind in ('product', 'estimate')),
  created_at timestamptz not null default now(),
  check (kcal_low <= kcal_high)
);
create index on nutrition.food_entries (user_id, eaten_on);

create table nutrition.weigh_ins (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  measured_at timestamptz not null default now(),
  weight_kg numeric not null check (weight_kg between 30 and 250),
  source text not null check (source in ('shortcut', 'chat', 'web')),
  created_at timestamptz not null default now()
);
create index on nutrition.weigh_ins (user_id, measured_at);

create table nutrition.day_tags (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day date not null,
  status text not null check (status in ('deficit', 'even', 'surplus')),
  note text,
  created_at timestamptz not null default now(),
  unique (user_id, day)
);

alter table nutrition.products enable row level security;
alter table nutrition.food_entries enable row level security;
alter table nutrition.weigh_ins enable row level security;
alter table nutrition.day_tags enable row level security;

create policy "own rows" on nutrition.products for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own rows" on nutrition.food_entries for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own rows" on nutrition.weigh_ins for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own rows" on nutrition.day_tags for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

grant usage on schema nutrition to authenticated, service_role;
grant select, insert, update, delete on all tables in schema nutrition to authenticated, service_role;
grant usage, select on all sequences in schema nutrition to authenticated, service_role;
