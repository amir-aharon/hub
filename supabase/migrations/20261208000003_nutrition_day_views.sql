-- Day-level KPIs: per-day intake and status, today's space left, weekly balance.

create view nutrition.daily_summary with (security_invoker = true) as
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
         sum(protein_g) as protein_g
  from nutrition.food_entries
  group by user_id, eaten_on
),
base as (
  select d.user_id, d.day,
         i.kcal_low, i.kcal_mid, i.kcal_high, i.protein_g,
         core.target_at(d.user_id, 'kcal_budget_daily', d.day) as budget,
         t.status as tag_status,
         t.note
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
       tag_status is not null as confirmed
from classified;

create view nutrition.today with (security_invoker = true) as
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
         coalesce(sum(f.protein_g), 0) as protein_g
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
       core.target_at(s.user_id, 'protein_g_daily', s.day) as protein_target
from sums s;

create view nutrition.week_balance with (security_invoker = true) as
select user_id,
       core.week_start(user_id, day) as week_start,
       count(*) filter (where status = 'deficit') as deficit,
       count(*) filter (where status = 'even') as even,
       count(*) filter (where status = 'surplus') as surplus,
       count(*) filter (where not confirmed and status is not null
                          and day < core.local_today(user_id)) as unconfirmed,
       count(*) filter (where status = 'deficit')
         - count(*) filter (where status = 'surplus') as balance
from nutrition.daily_summary
group by user_id, core.week_start(user_id, day);

grant select on nutrition.daily_summary, nutrition.today, nutrition.week_balance
  to authenticated, service_role;
