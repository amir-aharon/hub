-- Weight KPIs: daily weight + 7-day average, progress (rate, ETA, budget hint),
-- goal-pace line, and the warnings shown on the widget and dashboard.

create view nutrition.weight_daily with (security_invoker = true) as
with firsts as (
  select distinct on (user_id, core.local_date(user_id, measured_at))
         user_id,
         core.local_date(user_id, measured_at) as day,
         weight_kg
  from nutrition.weigh_ins
  order by user_id, core.local_date(user_id, measured_at), measured_at
)
select user_id, day, weight_kg,
       round(avg(weight_kg) over (
         partition by user_id order by day
         range between interval '6 days' preceding and current row), 2) as avg_7d
from firsts;

create view nutrition.progress with (security_invoker = true) as
with u as (
  select user_id, core.local_today(user_id) as today
  from (select distinct user_id from core.targets) x
),
latest as (
  select distinct on (user_id) user_id, day as latest_day, weight_kg as latest_weight, avg_7d as current_avg
  from nutrition.weight_daily
  order by user_id, day desc
),
r_now as (
  select w.user_id,
         regr_slope(w.weight_kg::float8, (w.day - date '2000-01-01')::float8) * 7 as rate,
         count(*) as n
  from nutrition.weight_daily w join u on u.user_id = w.user_id
  where w.day between u.today - 13 and u.today
  group by w.user_id
),
r_prev as (
  select w.user_id,
         regr_slope(w.weight_kg::float8, (w.day - date '2000-01-01')::float8) * 7 as rate,
         count(*) as n
  from nutrition.weight_daily w join u on u.user_id = w.user_id
  where w.day between u.today - 20 and u.today - 7
  group by w.user_id
),
first_day as (
  select user_id, min(day) as first_day from nutrition.weight_daily group by user_id
),
base as (
  select u.user_id, u.today,
         l.latest_day, l.latest_weight, l.current_avg,
         case when coalesce(rn.n, 0) >= 7 then round(rn.rate::numeric, 3) end as rate_kg_wk,
         coalesce(rn.n, 0) as weigh_ins_14d,
         case when coalesce(rp.n, 0) >= 7 then rp.rate::numeric end as rate_prev,
         core.target_at(u.user_id, 'target_rate_kg_per_week', u.today) as target_rate,
         core.target_at(u.user_id, 'goal_weight_kg', u.today) as goal_kg,
         nullif(core.setting(u.user_id, 'cut_start_date', ''), '')::date as start_date,
         fd.first_day
  from u
  left join latest l on l.user_id = u.user_id
  left join r_now rn on rn.user_id = u.user_id
  left join r_prev rp on rp.user_id = u.user_id
  left join first_day fd on fd.user_id = u.user_id
)
select b.user_id, b.latest_day, b.latest_weight, b.current_avg, b.rate_kg_wk, b.weigh_ins_14d,
       b.target_rate, b.goal_kg,
       case
         when b.current_avg is null or b.goal_kg is null then null
         when b.current_avg <= b.goal_kg then 0
         when b.rate_kg_wk < 0 then round((b.current_avg - b.goal_kg) / (-b.rate_kg_wk), 1)
       end as eta_weeks,
       b.start_date,
       (select w.avg_7d from nutrition.weight_daily w
         where w.user_id = b.user_id and w.day >= b.start_date
         order by w.day limit 1) as start_weight,
       case
         when b.first_day <= b.today - 13
          and b.rate_kg_wk is not null and b.rate_prev is not null and b.target_rate is not null
          and -b.rate_kg_wk < b.target_rate - 0.15
          and -b.rate_prev < b.target_rate - 0.15
         then round(((b.target_rate - (-b.rate_kg_wk)) * 7700 / 7) / 50) * 50
       end as budget_hint_kcal
from base b;

create view nutrition.pace_line with (security_invoker = true) as
with p as (
  select user_id, start_date, start_weight, goal_kg
  from nutrition.progress
  where start_date is not null and start_weight is not null
),
s as (
  select p.user_id, p.start_date + g as day, p.start_weight, p.goal_kg,
         case when g = 0 then 0
              else coalesce(core.target_at(p.user_id, 'target_rate_kg_per_week', p.start_date + g), 0) / 7
         end as step
  from p cross join generate_series(0, 365) g
),
c0 as (
  select user_id, day, goal_kg,
         start_weight - sum(step) over (partition by user_id order by day) as expected_kg
  from s
),
c as (
  select c0.*, lag(expected_kg) over (partition by user_id order by day) as prev_expected
  from c0
)
select user_id, day, round(expected_kg, 2) as expected_kg
from c
where goal_kg is null or prev_expected is null or prev_expected > goal_kg;

create view nutrition.warnings with (security_invoker = true) as
select p.user_id, 'nutrition'::text as module, 1 as priority, 'pace_behind'::text as code,
       format('losing %s/wk vs %s planned, budget probably ~%s too high',
              to_char(-p.rate_kg_wk, 'FM0.0'), to_char(p.target_rate, 'FM0.0'), p.budget_hint_kcal) as text
from nutrition.progress p
where p.budget_hint_kcal is not null
union all
select p.user_id, 'nutrition', 2, 'no_weigh_in',
       format('no weigh-in for %s days', core.local_today(p.user_id) - p.latest_day)
from nutrition.progress p
where p.latest_day is not null and core.local_today(p.user_id) - p.latest_day >= 3
union all
select w.user_id, 'nutrition', 3, 'unconfirmed',
       case when w.unconfirmed = 1 then '1 day to confirm' else w.unconfirmed || ' days to confirm' end
from nutrition.week_balance w
where w.week_start = core.week_start(w.user_id, core.local_today(w.user_id))
  and w.unconfirmed > 0;

grant select on nutrition.weight_daily, nutrition.progress, nutrition.pace_line, nutrition.warnings
  to authenticated, service_role;
