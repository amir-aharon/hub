-- core: shared settings, versioned targets, and date helpers used by every module.

create schema if not exists core;

create table core.settings (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  key text not null,
  value text not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);

create table core.targets (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  key text not null,
  value numeric not null,
  valid_from date not null,
  created_at timestamptz not null default now(),
  unique (user_id, key, valid_from)
);

alter table core.settings enable row level security;
alter table core.targets enable row level security;

create policy "own rows" on core.settings for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own rows" on core.targets for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create function core.setting(p_user uuid, p_key text, p_default text)
returns text language sql stable as $$
  select coalesce(
    (select value from core.settings where user_id = p_user and key = p_key),
    p_default)
$$;

create function core.local_today(p_user uuid)
returns date language sql stable as $$
  select (now() at time zone core.setting(p_user, 'timezone', 'UTC'))::date
$$;

create function core.local_date(p_user uuid, p_ts timestamptz)
returns date language sql stable as $$
  select (p_ts at time zone core.setting(p_user, 'timezone', 'UTC'))::date
$$;

create function core.target_at(p_user uuid, p_key text, p_day date)
returns numeric language sql stable as $$
  select value from core.targets
  where user_id = p_user and key = p_key and valid_from <= p_day
  order by valid_from desc
  limit 1
$$;

create function core.week_start(p_user uuid, p_day date)
returns date language sql stable as $$
  select p_day - ((extract(dow from p_day)::int
                   - core.setting(p_user, 'week_starts_on', '1')::int + 7) % 7)
$$;

grant usage on schema core to authenticated, service_role;
grant select, insert, update, delete on all tables in schema core to authenticated, service_role;
grant usage, select on all sequences in schema core to authenticated, service_role;
grant execute on all functions in schema core to authenticated, service_role;
