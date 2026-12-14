-- Nutrition redesign: pending meals (logged, not yet estimated) and a two-way off-pace rule.

-- Pending entries carry no numbers; every other kind must have them.
alter table nutrition.food_entries
  alter column kcal_low drop not null,
  alter column kcal_high drop not null,
  alter column protein_g drop not null,
  alter column protein_g drop default;

alter table nutrition.food_entries drop constraint food_entries_kind_check;
alter table nutrition.food_entries add constraint food_entries_kind_check
  check (kind in ('product', 'estimate', 'pending'));
alter table nutrition.food_entries add constraint food_entries_pending_nulls
  check ((kind = 'pending' and kcal_low is null and kcal_high is null and protein_g is null)
      or (kind <> 'pending' and kcal_low is not null and kcal_high is not null and protein_g is not null));

-- daily_summary: append pending_count
create or replace view nutrition.daily_summary with (security_invoker = true) as
with days as (
  select user_id, eaten_on as day from nutrition.food_entries
  union
  select user_id, day from nutrition.day_tags
),
intake as (
  select user_id, eaten_on as day,
         sum(kcal_low) as kcal_low,
         sum((kcal_low + kcal_high) / 2) as kcal_mid,
         sum(kcal_high) as kcal_high,
         sum(protein_g) as protein_g,
         count(*) filter (where kind = 'pending') as pending_count
  from nutrition.food_entries
  group by user_id, eaten_on
),
base as (
  select d.user_id, d.day,
         i.kcal_low, i.kcal_mid, i.kcal_high, i.protein_g,
         core.target_at(d.user_id, 'kcal_budget_daily', d.day) as budget,
         t.status as tag_status,
         t.note,
         coalesce(i.pending_count, 0)::int as pending_count
  from days d
  left join intake i on i.user_id = d.user_id and i.day = d.day
  left join nutrition.day_tags t on t.user_id = d.user_id and t.day = d.day
  where d.day <= core.local_today(d.user_id)
),
classified as (
  select b.*,
         case
           when b.kcal_mid is null or b.budget is null then null
           when b.kcal_mid <= b.budget - 100 then 'deficit'
           when b.kcal_mid > b.budget + 100 then 'surplus'
           else 'even'
         end as provisional_status
  from base b
)
select user_id, day, kcal_low, kcal_mid, kcal_high, protein_g, budget,
       provisional_status, tag_status, note,
       coalesce(tag_status, provisional_status) as status,
       tag_status is not null as confirmed,
       pending_count
from classified;

-- today: append pending_count
create or replace view nutrition.today with (security_invoker = true) as
with u as (
  select distinct user_id from core.targets
),
d as (
  select user_id, core.local_today(user_id) as day from u
),
sums as (
  select d.user_id, d.day,
         coalesce(sum(f.kcal_low), 0) as kcal_low,
         coalesce(sum((f.kcal_low + f.kcal_high) / 2), 0) as kcal_mid,
         coalesce(sum(f.kcal_high), 0) as kcal_high,
         coalesce(sum(f.protein_g), 0) as protein_g,
         count(f.id) filter (where f.kind = 'pending')::int as pending_count
  from d
  left join nutrition.food_entries f on f.user_id = d.user_id and f.eaten_on = d.day
  group by d.user_id, d.day
)
select s.user_id, s.day,
       core.target_at(s.user_id, 'kcal_budget_daily', s.day) as budget,
       s.kcal_low, s.kcal_mid, s.kcal_high,
       core.target_at(s.user_id, 'kcal_budget_daily', s.day) - s.kcal_mid as space_left,
       core.target_at(s.user_id, 'kcal_budget_daily', s.day) - s.kcal_high as space_left_low,
       core.target_at(s.user_id, 'kcal_budget_daily', s.day) - s.kcal_low as space_left_high,
       s.protein_g,
       core.target_at(s.user_id, 'protein_g_daily', s.day) as protein_target,
       s.pending_count
from sums s;

-- progress: two-way off-pace rule; append pace_tolerance and off_pace
create or replace view nutrition.progress with (security_invoker = true) as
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
         fd.first_day,
         coalesce(core.target_at(u.user_id, 'pace_tolerance_kg_per_week', u.today), 0.25) as tol
  from u
  left join latest l on l.user_id = u.user_id
  left join r_now rn on rn.user_id = u.user_id
  left join r_prev rp on rp.user_id = u.user_id
  left join first_day fd on fd.user_id = u.user_id
),
paced as (
  select b.*,
         case
           when b.first_day <= b.today - 13
            and b.rate_kg_wk is not null and b.rate_prev is not null and b.target_rate is not null
           then case
             when -b.rate_kg_wk < b.target_rate - b.tol and -b.rate_prev < b.target_rate - b.tol then 'slow'
             when -b.rate_kg_wk > b.target_rate + b.tol and -b.rate_prev > b.target_rate + b.tol then 'fast'
           end
         end as off_pace
  from base b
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
         when b.off_pace is not null
         then round((abs(b.target_rate - (-b.rate_kg_wk)) * 7700 / 7) / 50) * 50
       end as budget_hint_kcal,
       b.tol as pace_tolerance,
       b.off_pace
from paced b;

-- warnings: pace_behind (slow) keeps its wording; add pace_ahead (fast)
create or replace view nutrition.warnings with (security_invoker = true) as
select p.user_id, 'nutrition'::text as module, 1 as priority, 'pace_behind'::text as code,
       format('%s vs %s planned, budget probably ~%s too high',
              case when p.rate_kg_wk < 0 then 'losing ' || to_char(-p.rate_kg_wk, 'FM0.0') || '/wk'
                   when p.rate_kg_wk > 0 then 'gaining ' || to_char(p.rate_kg_wk, 'FM0.0') || '/wk'
                   else 'not losing' end,
              to_char(p.target_rate, 'FM0.0'), p.budget_hint_kcal) as text
from nutrition.progress p
where p.off_pace = 'slow'
union all
select p.user_id, 'nutrition', 1, 'pace_ahead',
       format('losing %s/wk vs %s planned, budget could be ~%s higher',
              to_char(-p.rate_kg_wk, 'FM0.0'), to_char(p.target_rate, 'FM0.0'), p.budget_hint_kcal)
from nutrition.progress p
where p.off_pace = 'fast'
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
