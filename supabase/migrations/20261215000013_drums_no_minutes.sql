-- Drums redesign: drums no longer tracks time. Drops sessions.minutes for good
-- (the stored durations are deleted). active_skills selected it, so it is rebuilt without it.

drop view drums.active_skills;

alter table drums.sessions drop column minutes;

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
          select se.id, se.played_on, se.note, st.position, st.title
          from drums.sessions se
          left join drums.skill_steps st on st.id = se.step_id
          where se.skill_id = b.skill_id
          order by se.played_on desc, se.id desc
          limit 3) r) as recent,
       cat.exploring as category_exploring,
       case when cat.exploring then
         (select coalesce(jsonb_agg(r order by r.played_on desc, r.id desc), '[]'::jsonb) from (
            select se.id, se.played_on, k.name as skill_name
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

grant select on drums.active_skills to authenticated, service_role;

create or replace function drums.check_session()
returns trigger language plpgsql as $$
declare
  k text;
  step_skill bigint;
begin
  -- Editing only the note of an old session never re-checks the rules.
  if tg_op = 'UPDATE' and new.played_on = old.played_on and new.skill_id = old.skill_id
     and new.step_id is not distinct from old.step_id then
    return new;
  end if;
  k := drums.session_kind(new.user_id, new.skill_id, new.played_on);
  if k is null then
    raise exception 'drums: skill not active or exploring on %', new.played_on;
  end if;
  if k = 'active' and new.step_id is null then
    raise exception 'drums: step required for an active skill';
  end if;
  if new.step_id is not null then
    select skill_id into step_skill from drums.skill_steps where id = new.step_id;
    if step_skill is distinct from new.skill_id then
      raise exception 'drums: step belongs to another skill';
    end if;
  end if;
  return new;
end
$$;

