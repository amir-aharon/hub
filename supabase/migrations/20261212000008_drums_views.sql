-- drums KPIs. The web app and the widget read these; nothing recomputes them client-side.

-- The open cycle, when the review is due (7 days before the end of its month),
-- and the weekend to suggest (last Saturday of the month and the day after).
create view drums.open_cycle with (security_invoker = true) as
select c.user_id, c.id, c.label_month, c.started_on,
       l.due_on,
       core.local_today(c.user_id) >= l.due_on as due,
       w.weekend_start,
       w.weekend_start + 1 as weekend_end
from drums.cycles c
cross join lateral (
  select ((c.label_month + interval '1 month')::date - 1) as last_day,
         ((c.label_month + interval '1 month')::date - 7) as due_on
) l
cross join lateral (
  select l.last_day - ((extract(dow from l.last_day)::int + 1) % 7) as weekend_start
) w
where c.reviewed_on is null;

-- One row per skill of the open cycle.
create view drums.active_skills with (security_invoker = true) as
with oc as (
  select * from drums.cycles where reviewed_on is null
),
base as (
  select s.user_id, s.id as skill_id, s.name, s.category, s.state, s.done_on,
         oc.id as cycle_id, oc.label_month, oc.started_on
  from oc
  join drums.cycle_skills cs on cs.cycle_id = oc.id
  join drums.skills s on s.id = cs.skill_id
),
cat as (
  select cycle_id, category, bool_and(done_on is not null) as exploring
  from base group by cycle_id, category
)
select b.user_id, b.skill_id, b.name, b.category, b.state, b.done_on,
       (select count(*)::int
        from drums.cycles c2
        join drums.cycle_skills cs2 on cs2.cycle_id = c2.id and cs2.skill_id = b.skill_id
        where c2.user_id = b.user_id
          and c2.label_month > coalesce((
            select max(c3.label_month) from drums.cycles c3
            where c3.user_id = b.user_id and c3.label_month < b.label_month
              and not exists (select 1 from drums.cycle_skills cs3
                              where cs3.cycle_id = c3.id and cs3.skill_id = b.skill_id)
          ), '-infinity'::date)) as month_n,
       (select count(*)::int from drums.skill_steps st where st.skill_id = b.skill_id) as step_count,
       (select count(*)::int from drums.sessions se
        where se.skill_id = b.skill_id and se.played_on >= b.started_on) as cycle_sessions,
       (select coalesce(jsonb_agg(r order by r.played_on desc, r.id desc), '[]'::jsonb) from (
          select se.id, se.played_on, se.minutes, se.note, st.position, st.title
          from drums.sessions se
          left join drums.skill_steps st on st.id = se.step_id
          where se.skill_id = b.skill_id
          order by se.played_on desc, se.id desc
          limit 3) r) as recent,
       cat.exploring as category_exploring,
       case when cat.exploring then
         (select coalesce(jsonb_agg(r order by r.played_on desc, r.id desc), '[]'::jsonb) from (
            select se.id, se.played_on, se.minutes, k.name as skill_name
            from drums.sessions se
            join drums.skills k on k.id = se.skill_id
            where se.user_id = b.user_id and k.category = b.category
              and se.played_on >= b.started_on
              and drums.session_kind(se.user_id, se.skill_id, se.played_on) = 'exploring'
            order by se.played_on desc, se.id desc
            limit 3) r)
       else '[]'::jsonb end as explored
from base b
join cat on cat.cycle_id = b.cycle_id and cat.category = b.category;

-- Hit or miss per local day and category, for the last 365 days.
create view drums.category_days with (security_invoker = true) as
with u as (
  select distinct user_id from drums.skills
),
d as (
  select u.user_id, g::date as day
  from u, generate_series(core.local_today(u.user_id) - 364, core.local_today(u.user_id), interval '1 day') g
),
c as (
  select unnest(array['technique', 'coordination', 'time_feel']) as category
)
select d.user_id, d.day, c.category,
       exists (
         select 1 from drums.sessions se join drums.skills k on k.id = se.skill_id
         where se.user_id = d.user_id and se.played_on = d.day and k.category = c.category
       ) as hit
from d cross join c;

-- Hit or miss per local day across all categories (the Year grid): 365 rows.
create view drums.practice_days with (security_invoker = true) as
select user_id, day, bool_or(hit) as hit
from drums.category_days
group by user_id, day;

-- The whole pool, with hints for picking.
create view drums.pool with (security_invoker = true) as
select s.user_id, s.id as skill_id, s.name, s.category, s.state, s.done_on,
       (select count(*)::int from drums.skill_steps st where st.skill_id = s.id) as step_count,
       ls.position as last_step_position,
       ls.title as last_step_title,
       (select count(*)::int from drums.sessions se
        where se.skill_id = s.id
          and drums.session_kind(se.user_id, se.skill_id, se.played_on) = 'exploring') as explored_count,
       coalesce((
         select array_agg(so.title order by so.title)
         from drums.song_skills ss join drums.songs so on so.id = ss.song_id
         where ss.skill_id = s.id and s.state <> 'done'
           and exists (select 1 from drums.song_skills ss2 join drums.skills k2 on k2.id = ss2.skill_id
                       where ss2.song_id = so.id and k2.state <> 'done')
       ), '{}'::text[]) as unblocks,
       (select max(c.label_month) from drums.cycles c
        join drums.cycle_skills cs on cs.cycle_id = c.id
        where cs.skill_id = s.id and cs.outcome = 'backlog' and c.reviewed_on is not null) as left_cycle_month
from drums.skills s
left join lateral (
  select st.position, st.title
  from drums.sessions se join drums.skill_steps st on st.id = se.step_id
  where se.skill_id = s.id
  order by se.played_on desc, se.id desc
  limit 1
) ls on true;

-- Songs: ready when every linked skill is done (and when none are linked).
create view drums.song_status with (security_invoker = true) as
select so.user_id, so.id as song_id, so.title, so.artist,
       not exists (select 1 from drums.song_skills ss join drums.skills k on k.id = ss.skill_id
                   where ss.song_id = so.id and k.state <> 'done') as ready,
       coalesce((
         select jsonb_agg(jsonb_build_object('skill_id', k.id, 'name', k.name, 'state', k.state) order by k.name)
         from drums.song_skills ss join drums.skills k on k.id = ss.skill_id
         where ss.song_id = so.id
       ), '[]'::jsonb) as skills
from drums.songs so;

-- One line per cycle for the Year tab.
create view drums.cycle_summary with (security_invoker = true) as
select c.user_id, c.id as cycle_id, c.label_month, c.started_on, c.reviewed_on,
       c.reviewed_on is null as open,
       coalesce(array_agg(k.name order by k.name) filter (where cs.outcome = 'done'), '{}') as done,
       coalesce(array_agg(k.name order by k.name) filter (where cs.outcome = 'extended'), '{}') as extended,
       coalesce(array_agg(k.name order by k.name) filter (where cs.outcome = 'backlog'), '{}') as to_backlog,
       coalesce(array_agg(k.name order by k.name) filter (where cs.outcome is null and k.id is not null), '{}') as in_progress
from drums.cycles c
left join drums.cycle_skills cs on cs.cycle_id = c.id
left join drums.skills k on k.id = cs.skill_id
group by c.user_id, c.id;

grant select on drums.open_cycle, drums.active_skills, drums.category_days, drums.practice_days, drums.pool,
  drums.song_status, drums.cycle_summary to authenticated, service_role;
