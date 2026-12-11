begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000003', 't3@example.local'),
  ('00000000-0000-0000-0000-000000000004', 't4@example.local'),
  ('00000000-0000-0000-0000-000000000005', 't5@example.local');
\set u '''00000000-0000-0000-0000-000000000003'''
\set e '''00000000-0000-0000-0000-000000000004'''
\set f '''00000000-0000-0000-0000-000000000005'''

insert into core.settings (user_id, key, value) values
  (:u, 'timezone', 'UTC'), (:u, 'cut_start_date', (current_date - 20)::text),
  (:e, 'timezone', 'UTC'), (:f, 'timezone', 'UTC');
insert into core.targets (user_id, key, value, valid_from) values
  (:u, 'goal_weight_kg', 76, current_date - 30), (:u, 'target_rate_kg_per_week', 0.7, current_date - 30),
  (:e, 'goal_weight_kg', 76, current_date - 30), (:f, 'goal_weight_kg', 76, current_date - 30);

-- u: one weigh-in per day for 21 days, -0.1 kg/day from 85.0; plus a later, heavier second weigh-in today
insert into nutrition.weigh_ins (user_id, measured_at, weight_kg, source)
select :u, ((current_date - 20 + g) + time '07:00') at time zone 'UTC', 85.0 - 0.1 * g, 'chat'
from generate_series(0, 20) g;
insert into nutrition.weigh_ins (user_id, measured_at, weight_kg, source)
values (:u, (current_date + time '20:00') at time zone 'UTC', 90, 'chat');

select is((select weight_kg from nutrition.weight_daily where user_id = :u and day = current_date), 83.0, 'first weigh-in of the day counts');
select ok((select abs(rate_kg_wk + 0.7) < 0.001 from nutrition.progress where user_id = :u), 'rate is -0.7 kg/wk');
select is((select current_avg from nutrition.progress where user_id = :u), 83.30, '7-day average');
select is((select eta_weeks from nutrition.progress where user_id = :u), 10.4, 'eta = (83.3-76)/0.7');
select is((select budget_hint_kcal from nutrition.progress where user_id = :u), null, 'on pace: no budget hint');

update core.targets set value = 1.0 where user_id = :u and key = 'target_rate_kg_per_week';
select is((select budget_hint_kcal from nutrition.progress where user_id = :u), 350::numeric, 'behind by 0.3/wk -> ~350 kcal hint');
select is((select code from nutrition.warnings where user_id = :u and priority = 1), 'pace_behind', 'pace_behind warning, priority 1');
select is((select text from nutrition.warnings where user_id = :u and priority = 1),
          'losing 0.7/wk vs 1.0 planned, budget probably ~350 too high', 'pace warning wording');

update core.targets set value = 0.8 where user_id = :u and key = 'target_rate_kg_per_week';
select is((select budget_hint_kcal from nutrition.progress where user_id = :u), null, 'gap 0.1 < 0.15 -> no hint');

-- pace line bends at a rate change
update core.targets set value = 0.7 where user_id = :u and key = 'target_rate_kg_per_week';
insert into core.targets (user_id, key, value, valid_from) values (:u, 'target_rate_kg_per_week', 0.35, current_date - 6);
select is((select expected_kg from nutrition.pace_line where user_id = :u and day = current_date),
          round(85.0 - 13 * 0.1 - 7 * 0.05, 2), 'pace line bends, does not restart');

-- e: no weigh-ins at all
select is((select count(*) from nutrition.progress where user_id = :e), 1::bigint, 'progress row exists with no weigh-ins');
select is((select rate_kg_wk from nutrition.progress where user_id = :e), null, 'no rate with no weigh-ins');

-- f: 5 weigh-ins, the last 4 days ago
insert into nutrition.weigh_ins (user_id, measured_at, weight_kg, source)
select :f, ((current_date - 8 + g) + time '07:00') at time zone 'UTC', 80, 'chat' from generate_series(0, 4) g;
select is((select rate_kg_wk from nutrition.progress where user_id = :f), null, 'fewer than 7 weigh-ins -> no rate');
select is((select eta_weeks from nutrition.progress where user_id = :f), null, 'no rate -> no eta');
select is((select text from nutrition.warnings where user_id = :f and code = 'no_weigh_in'), 'no weigh-in for 4 days', 'no weigh-in warning');

-- gaining while target is to lose
insert into core.targets (user_id, key, value, valid_from) values (:f, 'target_rate_kg_per_week', 0.5, current_date - 30);
insert into nutrition.weigh_ins (user_id, measured_at, weight_kg, source)
select :f, ((current_date - 20 + g) + time '06:00') at time zone 'UTC', 80 + 0.03 * g, 'chat' from generate_series(0, 20) g;
select ok((select text from nutrition.warnings where user_id = :f and code = 'pace_behind') like 'gaining %', 'gaining is worded as gaining');

select * from finish();
rollback;
