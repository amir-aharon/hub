-- drums rules: which sessions are allowed (checked against the session's own date),
-- step-delete guard, marking done, and starting a monthly cycle (the review).

-- A step that has sessions must not disappear: "no action" (not restrict) so that
-- deleting a whole skill can cascade through sessions and steps in one statement.
alter table drums.sessions drop constraint sessions_step_id_fkey;
alter table drums.sessions add constraint sessions_step_id_fkey
  foreign key (step_id) references drums.skill_steps(id) on delete no action;

-- Cycles covering a day. A review day belongs to both the old and the new cycle.
create function drums.cycles_on(p_user uuid, p_day date)
returns setof drums.cycles language sql stable as $$
  select * from drums.cycles
  where user_id = p_user and started_on <= p_day and (reviewed_on is null or p_day <= reviewed_on)
$$;

-- 'active' | 'exploring' | null (not allowed) for a session on p_day.
create function drums.session_kind(p_user uuid, p_skill bigint, p_day date)
returns text language sql stable as $$
  with s as (
    select id, category, state, done_on from drums.skills where id = p_skill and user_id = p_user
  ),
  cyc as (select id from drums.cycles_on(p_user, p_day)),
  is_active as (
    select 1
    from cyc
    join drums.cycle_skills cs on cs.cycle_id = cyc.id
    join s on s.id = cs.skill_id
    where s.done_on is null or p_day < s.done_on
  ),
  is_exploring as (
    select 1
    from cyc, s
    where s.state <> 'passed_on'
      and exists (
        select 1 from drums.cycle_skills cs join drums.skills k on k.id = cs.skill_id
        where cs.cycle_id = cyc.id and k.category = s.category)
      and not exists (
        select 1 from drums.cycle_skills cs join drums.skills k on k.id = cs.skill_id
        where cs.cycle_id = cyc.id and k.category = s.category
          and (k.done_on is null or k.done_on > p_day))
  )
  select case
    when exists (select 1 from is_active) then 'active'
    when exists (select 1 from is_exploring) then 'exploring'
  end
$$;

create function drums.check_session()
returns trigger language plpgsql as $$
declare
  k text;
  step_skill bigint;
begin
  -- Editing only minutes or the note of an old session never re-checks the rules.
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

create trigger check_session before insert or update on drums.sessions
  for each row execute function drums.check_session();

create function drums.check_step_delete()
returns trigger language plpgsql as $$
begin
  -- Deleting the whole skill cascades; only guard deletes of single steps.
  if not exists (select 1 from drums.skills where id = old.skill_id) then
    return old;
  end if;
  if exists (select 1 from drums.sessions where step_id = old.id) then
    raise exception 'drums: step has sessions; rename or move it instead';
  end if;
  return old;
end
$$;

create trigger check_step_delete before delete on drums.skill_steps
  for each row execute function drums.check_step_delete();

create function drums.mark_done(p_skill bigint)
returns void language plpgsql as $$
declare
  u uuid := auth.uid();
  t date := core.local_today(auth.uid());
begin
  update drums.skills set state = 'done', done_on = t
  where id = p_skill and user_id = u and state = 'in_progress';
  if not found then
    raise exception 'drums: only an in-progress skill can be marked done';
  end if;
  update drums.cycle_skills cs set outcome = 'done'
  from drums.cycles c
  where cs.cycle_id = c.id and c.user_id = u and c.reviewed_on is null and cs.skill_id = p_skill;
end
$$;

create function drums.undo_done(p_skill bigint)
returns void language plpgsql as $$
declare
  u uuid := auth.uid();
  oc drums.cycles%rowtype;
begin
  select * into oc from drums.cycles where user_id = u and reviewed_on is null;
  if not found or not exists (
    select 1 from drums.skills s join drums.cycle_skills cs on cs.skill_id = s.id and cs.cycle_id = oc.id
    where s.id = p_skill and s.state = 'done' and s.done_on >= oc.started_on
  ) then
    raise exception 'drums: only a skill marked done in this month can be undone';
  end if;
  update drums.skills set state = 'in_progress', done_on = null where id = p_skill;
  update drums.cycle_skills set outcome = null where cycle_id = oc.id and skill_id = p_skill;
end
$$;

-- The review: close the open cycle with outcomes, then open the next one with
-- extended skills + picks. Returns the new cycle id.
create function drums.start_cycle(p_outcomes jsonb, p_picks bigint[])
returns bigint language plpgsql as $$
declare
  u uuid := auth.uid();
  t date := core.local_today(auth.uid());
  outcomes jsonb := coalesce(p_outcomes, '{}'::jsonb);
  picks bigint[] := coalesce(p_picks, '{}'::bigint[]);
  oc drums.cycles%rowtype;
  has_open boolean;
  due date;
  new_label date;
  ids bigint[];
  new_id bigint;
begin
  if u is null then
    raise exception 'drums: not signed in';
  end if;
  if exists (select 1 from jsonb_each_text(outcomes) e where e.value not in ('done', 'extended', 'backlog')) then
    raise exception 'drums: outcome must be done, extended or backlog';
  end if;

  select * into oc from drums.cycles where user_id = u and reviewed_on is null;
  has_open := found;

  if has_open then
    due := (oc.label_month + interval '1 month')::date - 7;
    if t < due then
      raise exception 'drums: review not due until %', due;
    end if;
    if exists (
      select 1 from drums.cycle_skills cs join drums.skills s on s.id = cs.skill_id
      where cs.cycle_id = oc.id and s.state = 'in_progress' and not (outcomes ? cs.skill_id::text)
    ) then
      raise exception 'drums: choose done, extend or back to backlog for every skill';
    end if;

    update drums.cycle_skills cs set outcome = e.value
    from jsonb_each_text(outcomes) e
    where cs.cycle_id = oc.id and cs.skill_id = e.key::bigint and cs.outcome is distinct from 'done';

    update drums.skills s set state = 'done', done_on = coalesce(s.done_on, t)
    from jsonb_each_text(outcomes) e
    where s.id = e.key::bigint and s.user_id = u and e.value = 'done' and s.state = 'in_progress';

    update drums.skills s set state = 'backlog'
    from jsonb_each_text(outcomes) e
    where s.id = e.key::bigint and s.user_id = u and e.value = 'backlog' and s.state = 'in_progress';

    update drums.cycles set reviewed_on = t where id = oc.id;
    new_label := (oc.label_month + interval '1 month')::date;
  else
    select greatest(date_trunc('month', t)::date, (max(label_month) + interval '1 month')::date)
      into new_label
    from drums.cycles where user_id = u;
    new_label := coalesce(new_label, date_trunc('month', t)::date);
  end if;

  if exists (
    select 1 from unnest(picks) p
    left join drums.skills s on s.id = p and s.user_id = u
    where s.id is null or s.state <> 'backlog'
       or not exists (select 1 from drums.skill_steps st where st.skill_id = s.id)
  ) then
    raise exception 'drums: picks must be backlog skills with at least one step';
  end if;

  select array_agg(distinct x) into ids from (
    select cs.skill_id as x from drums.cycle_skills cs
    where has_open and cs.cycle_id = oc.id and cs.outcome = 'extended'
    union
    select unnest(picks)
  ) q;

  if coalesce(array_length(ids, 1), 0) not between 3 and 4
     or (select count(distinct category) from drums.skills where id = any(ids)) < 3 then
    raise exception 'drums: need 3–4 skills with one per category';
  end if;

  insert into drums.cycles (user_id, label_month, started_on)
  values (u, new_label, t)
  returning id into new_id;

  insert into drums.cycle_skills (user_id, cycle_id, skill_id)
  select u, new_id, x from unnest(ids) x;

  update drums.skills set state = 'in_progress' where id = any(picks) and user_id = u;

  return new_id;
end
$$;

grant execute on all functions in schema drums to authenticated, service_role;
