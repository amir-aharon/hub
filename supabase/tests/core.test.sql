begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000000001', 't1@example.local');
\set u '''00000000-0000-0000-0000-000000000001'''

select has_table('core', 'settings', 'core.settings exists');
select has_table('core', 'targets', 'core.targets exists');

insert into core.settings (user_id, key, value) values (:u, 'timezone', 'Pacific/Kiritimati');
select is(core.local_today(:u), (now() at time zone 'Pacific/Kiritimati')::date, 'local_today uses the timezone setting');

insert into core.targets (user_id, key, value, valid_from) values
  (:u, 'kcal_budget_daily', 2000, core.local_today(:u) - 10),
  (:u, 'kcal_budget_daily', 1800, core.local_today(:u) - 3);
select is(core.target_at(:u, 'kcal_budget_daily', core.local_today(:u) - 5), 2000::numeric, 'older target applies before change');
select is(core.target_at(:u, 'kcal_budget_daily', core.local_today(:u)), 1800::numeric, 'newer target applies after change');
select is(core.target_at(:u, 'kcal_budget_daily', core.local_today(:u) - 20), null, 'no target before first valid_from');

insert into core.settings (user_id, key, value) values (:u, 'week_starts_on', '0');
select is(core.week_start(:u, date '2026-12-10'), date '2026-12-06', 'Thursday -> Sunday week start');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000099","role":"authenticated"}';
select is((select count(*) from core.targets), 0::bigint, 'RLS hides other users targets');

select * from finish();
rollback;
