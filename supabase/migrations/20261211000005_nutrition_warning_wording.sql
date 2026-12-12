-- Pace warning said "losing -0.2/wk" when gaining. Say "gaining 0.2/wk" instead.
create or replace view nutrition.warnings with (security_invoker = true) as
select p.user_id, 'nutrition'::text as module, 1 as priority, 'pace_behind'::text as code,
       format('%s vs %s planned, budget probably ~%s too high',
              case when p.rate_kg_wk < 0 then 'losing ' || to_char(-p.rate_kg_wk, 'FM0.0') || '/wk'
                   when p.rate_kg_wk > 0 then 'gaining ' || to_char(p.rate_kg_wk, 'FM0.0') || '/wk'
                   else 'not losing' end,
              to_char(p.target_rate, 'FM0.0'), p.budget_hint_kcal) as text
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
