begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000000002', 't2@example.local');
\set u '''00000000-0000-0000-0000-000000000002'''
insert into core.settings (user_id, key, value) values (:u, 'timezone', 'UTC'), (:u, 'week_starts_on', '0');
insert into core.targets (user_id, key, value, valid_from) values
  (:u, 'kcal_budget_daily', 2000, current_date - 30), (:u, 'protein_g_daily', 150, current_date - 30);

-- today with nothing logged
select is((select kcal_mid from nutrition.today where user_id = :u), 0::numeric, 'today: zero intake when nothing logged');
select is((select space_left from nutrition.today where user_id = :u), 2000::numeric, 'today: space left = budget when nothing logged');

-- check constraint
select throws_ok($$insert into nutrition.food_entries (user_id, eaten_on, description, kcal_low, kcal_high, protein_g, kind)
  values ('00000000-0000-0000-0000-000000000002', current_date, 'x', 900, 700, 1, 'estimate')$$, '23514', null, 'kcal_low > kcal_high rejected');
select throws_ok($$insert into nutrition.weigh_ins (user_id, weight_kg, source)
  values ('00000000-0000-0000-0000-000000000002', 821, 'chat')$$, '23514', null, 'weight 821 rejected');

-- three days: mid 1850 deficit, 1950 even, 2150 surplus
insert into nutrition.food_entries (user_id, eaten_on, description, kcal_low, kcal_high, protein_g, kind) values
  (:u, current_date - 4, 'a', 1800, 1900, 100, 'estimate'),
  (:u, current_date - 3, 'b', 1900, 2000, 100, 'estimate'),
  (:u, current_date - 2, 'c', 2100, 2200, 100, 'estimate');
select is((select provisional_status from nutrition.daily_summary where user_id = :u and day = current_date - 4), 'deficit', 'mid 1850 -> deficit');
select is((select provisional_status from nutrition.daily_summary where user_id = :u and day = current_date - 3), 'even', 'mid 1950 -> even');
select is((select provisional_status from nutrition.daily_summary where user_id = :u and day = current_date - 2), 'surplus', 'mid 2150 -> surplus');

-- tag overrides; re-tag replaces
insert into nutrition.day_tags (user_id, day, status) values (:u, current_date - 4, 'surplus');
select is((select status from nutrition.daily_summary where user_id = :u and day = current_date - 4), 'surplus', 'tag overrides provisional');
select is((select confirmed from nutrition.daily_summary where user_id = :u and day = current_date - 4), true, 'tagged day is confirmed');
insert into nutrition.day_tags (user_id, day, status) values (:u, current_date - 4, 'even')
  on conflict (user_id, day) do update set status = excluded.status;
select is((select count(*) from nutrition.day_tags where user_id = :u and day = current_date - 4), 1::bigint, 're-tag keeps one row');
select is((select status from nutrition.daily_summary where user_id = :u and day = current_date - 4), 'even', 're-tag replaces status');

-- budget change from today does not alter past days
insert into core.targets (user_id, key, value, valid_from) values (:u, 'kcal_budget_daily', 1500, current_date);
select is((select budget from nutrition.daily_summary where user_id = :u and day = current_date - 2), 2000::numeric, 'past day keeps its budget');
select is((select provisional_status from nutrition.daily_summary where user_id = :u and day = current_date - 2), 'surplus', 'past provisional status unchanged');

-- week balance: today's entries not counted as unconfirmed
insert into nutrition.food_entries (user_id, eaten_on, description, kcal_low, kcal_high, protein_g, kind)
  values (:u, current_date, 'today', 500, 600, 30, 'estimate');
select is(
  (select unconfirmed from nutrition.week_balance where user_id = :u and week_start = core.week_start(:u, current_date)),
  (select count(*) from nutrition.daily_summary where user_id = :u and not confirmed and status is not null
     and day < current_date and core.week_start(:u, day) = core.week_start(:u, current_date)),
  'unconfirmed counts only past untagged days of this week');

select * from finish();
rollback;
