begin;
create extension if not exists pgtap with schema extensions;
select plan(30);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'ra1@example.local'),
  ('00000000-0000-0000-0000-0000000000a2', 'ra2@example.local'),
  ('00000000-0000-0000-0000-0000000000a3', 'ra3@example.local'),
  ('00000000-0000-0000-0000-0000000000a4', 'ra4@example.local'),
  ('00000000-0000-0000-0000-0000000000a5', 'ra5@example.local'),
  ('00000000-0000-0000-0000-0000000000a6', 'ra6@example.local'),
  ('00000000-0000-0000-0000-0000000000a7', 'ra7@example.local');
\set p '''00000000-0000-0000-0000-0000000000a1'''
\set slow '''00000000-0000-0000-0000-0000000000a2'''
\set fast '''00000000-0000-0000-0000-0000000000a3'''
\set cur '''00000000-0000-0000-0000-0000000000a4'''
\set edge '''00000000-0000-0000-0000-0000000000a5'''
\set bud '''00000000-0000-0000-0000-0000000000a6'''
\set mid '''00000000-0000-0000-0000-0000000000a7'''

insert into core.settings (user_id, key, value) values
  (:p, 'timezone', 'UTC'), (:slow, 'timezone', 'UTC'), (:fast, 'timezone', 'UTC'),
  (:cur, 'timezone', 'UTC'), (:edge, 'timezone', 'UTC'), (:bud, 'timezone', 'UTC'),
  (:mid, 'timezone', 'Asia/Jerusalem');
insert into core.targets (user_id, key, value, valid_from) values
  (:p, 'kcal_budget_daily', 2000, current_date - 30),
  (:slow, 'target_rate_kg_per_week', 0.6, current_date - 30),
  (:fast, 'target_rate_kg_per_week', 0.6, current_date - 30),
  (:cur, 'target_rate_kg_per_week', 0.6, current_date - 30),
  (:edge, 'target_rate_kg_per_week', 0.6, current_date - 30),
  (:mid, 'kcal_budget_daily', 2000, '2026-01-01');

-- Step 1: pending entries
select throws_ok($$insert into nutrition.food_entries (user_id, eaten_on, description, kcal_low, kcal_high, protein_g, kind)
  values ('00000000-0000-0000-0000-0000000000a1', current_date, 'x', 100, 200, 5, 'pending')$$,
  '23514', null, 'pending with numbers rejected');
select throws_ok($$insert into nutrition.food_entries (user_id, eaten_on, description, kind)
  values ('00000000-0000-0000-0000-0000000000a1', current_date, 'x', 'estimate')$$,
  '23514', null, 'estimate without numbers rejected');
select throws_ok($$insert into nutrition.food_entries (user_id, eaten_on, description, kcal_low, kcal_high, kind)
  values ('00000000-0000-0000-0000-0000000000a1', current_date, 'x', 100, 200, 'estimate')$$,
  '23514', null, 'estimate without protein rejected');

insert into nutrition.food_entries (user_id, eaten_on, description, kcal_low, kcal_high, protein_g, kind)
  values (:p, current_date, 'lunch', 1000, 1200, 50, 'estimate');
select is((select kcal_mid from nutrition.today where user_id = :p), 1100::numeric, 'today: mid before pending');
insert into nutrition.food_entries (user_id, eaten_on, description, kind)
  values (:p, current_date, 'dinner', 'pending');
select is((select kcal_mid from nutrition.today where user_id = :p), 1100::numeric, 'today: pending adds 0 to kcal_mid');
select is((select kcal_mid from nutrition.daily_summary where user_id = :p and day = current_date), 1100::numeric, 'daily_summary: pending adds 0 to kcal_mid');
select is((select pending_count from nutrition.today where user_id = :p), 1, 'today: pending_count 1');
select is((select pending_count from nutrition.daily_summary where user_id = :p and day = current_date), 1, 'daily_summary: pending_count 1');
select is((select protein_g from nutrition.today where user_id = :p), 50::numeric, 'pending adds 0 protein');

-- Step 2: off pace. One weigh-in a day for 21 days (days today-20 .. today), 07:00 UTC.
-- slow: 0.30 kg/wk both weeks
insert into nutrition.weigh_ins (user_id, measured_at, weight_kg, source)
select :slow, ((current_date - 20 + g) + time '07:00') at time zone 'UTC', 85.0 - (0.3 / 7) * g, 'chat'
from generate_series(0, 20) g;
-- fast: 0.95 kg/wk both weeks
insert into nutrition.weigh_ins (user_id, measured_at, weight_kg, source)
select :fast, ((current_date - 20 + g) + time '07:00') at time zone 'UTC', 85.0 - (0.95 / 7) * g, 'chat'
from generate_series(0, 20) g;
-- cur: on pace (0.6/wk) through day 13, then flat: previous window on pace, current window slow
insert into nutrition.weigh_ins (user_id, measured_at, weight_kg, source)
select :cur, ((current_date - 20 + g) + time '07:00') at time zone 'UTC', 85.0 - (0.6 / 7) * least(g, 13), 'chat'
from generate_series(0, 20) g;
-- edge: exactly target - tolerance = 0.35 kg/wk (0.05 a day)
insert into nutrition.weigh_ins (user_id, measured_at, weight_kg, source)
select :edge, ((current_date - 20 + g) + time '07:00') at time zone 'UTC', 85.0 - 0.05 * g, 'chat'
from generate_series(0, 20) g;

select is((select pace_tolerance from nutrition.progress where user_id = :slow), 0.25::numeric, 'unset tolerance defaults to 0.25');
select is((select off_pace from nutrition.progress where user_id = :slow), 'slow', 'both weeks 0.30 vs 0.6 -> slow');
select is((select budget_hint_kcal from nutrition.progress where user_id = :slow), 350::numeric, 'slow: hint 350');
select is((select code from nutrition.warnings where user_id = :slow and priority = 1), 'pace_behind', 'slow: pace_behind warning');
select is((select off_pace from nutrition.progress where user_id = :fast), 'fast', 'both weeks 0.95 vs 0.6 -> fast');
select is((select budget_hint_kcal from nutrition.progress where user_id = :fast), 400::numeric, 'fast: hint 400');
select is((select code from nutrition.warnings where user_id = :fast and priority = 1), 'pace_ahead', 'fast: pace_ahead warning');
select is((select text from nutrition.warnings where user_id = :fast and code = 'pace_ahead'),
          'losing 1.0/wk vs 0.6 planned, budget could be ~400 higher', 'pace_ahead wording');

select ok((select rate_kg_wk from nutrition.progress where user_id = :cur) > -0.35, 'cur: current week is slow');
select is((select off_pace from nutrition.progress where user_id = :cur), null, 'only the current week off -> null');
select is((select budget_hint_kcal from nutrition.progress where user_id = :cur), null, 'only the current week off -> no hint');
select is((select count(*) from nutrition.warnings where user_id = :cur and priority = 1), 0::bigint, 'only the current week off -> no warning');

select is((select rate_kg_wk from nutrition.progress where user_id = :edge), -0.350::numeric, 'edge: rate is exactly -0.350');
select is((select off_pace from nutrition.progress where user_id = :edge), null, 'loss exactly target - tolerance -> not off pace');

insert into core.targets (user_id, key, value, valid_from) values (:slow, 'pace_tolerance_kg_per_week', 0.4, current_date);
select is((select pace_tolerance from nutrition.progress where user_id = :slow), 0.4::numeric, 'tolerance set today applies today');
select is((select off_pace from nutrition.progress where user_id = :slow), null, 'tolerance 0.4, loss 0.30 -> null');

-- Step 3: a past day keeps its own budget
insert into core.targets (user_id, key, value, valid_from) values
  (:bud, 'kcal_budget_daily', 2000, current_date - 10),
  (:bud, 'kcal_budget_daily', 1800, current_date);
insert into nutrition.food_entries (user_id, eaten_on, description, kcal_low, kcal_high, protein_g, kind)
  values (:bud, current_date - 5, 'meal', 1900, 2000, 100, 'estimate');
select is((select budget from nutrition.daily_summary where user_id = :bud and day = current_date - 5), 2000::numeric, 'past day reports its own budget');
select is((select provisional_status from nutrition.daily_summary where user_id = :bud and day = current_date - 5), 'even',
          'past provisional status uses 2000 (1950 is even; vs 1800 it would be surplus)');

-- Step 4: midnight in Asia/Jerusalem (UTC+3 in June). Both moments fall on the same UTC date.
select is(core.local_date(:mid, timestamptz '2026-06-10 20:30:00+00'), date '2026-06-10', '23:30 local is day D');
select is(core.local_date(:mid, timestamptz '2026-06-10 21:30:00+00'), date '2026-06-11', '00:30 local is day D+1');
insert into nutrition.food_entries (user_id, eaten_on, logged_at, description, kcal_low, kcal_high, protein_g, kind) values
  (:mid, core.local_date(:mid, timestamptz '2026-06-10 20:30:00+00'), '2026-06-10 20:30:00+00', 'late', 300, 300, 10, 'estimate'),
  (:mid, core.local_date(:mid, timestamptz '2026-06-10 21:30:00+00'), '2026-06-10 21:30:00+00', 'after midnight', 500, 500, 20, 'estimate');
select results_eq($$select day, kcal_mid from nutrition.daily_summary
  where user_id = '00000000-0000-0000-0000-0000000000a7' order by day$$,
  $$values (date '2026-06-10', 300::numeric), (date '2026-06-11', 500::numeric)$$,
  'entries land on D and D+1 in daily_summary');

select * from finish();
rollback;
