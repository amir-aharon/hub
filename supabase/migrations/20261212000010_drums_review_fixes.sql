-- Fixes from the branch review.

-- 1. The day a skill is marked done still counts as active for that skill, so the
--    session that finished it isn't reclassified as exploring. Other skills of the
--    category still open for exploring on that day ('active' is checked first).
create or replace function drums.session_kind(p_user uuid, p_skill bigint, p_day date)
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
    where s.done_on is null or p_day <= s.done_on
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

-- 2. A skill's category is fixed once it has been in a month: changing it would
--    empty that month's category and move its history to another row.
create function drums.check_skill_category()
returns trigger language plpgsql as $$
begin
  if new.category is distinct from old.category
     and exists (select 1 from drums.cycle_skills where skill_id = old.id) then
    raise exception 'drums: category is fixed once a skill has been in a month';
  end if;
  return new;
end
$$;

create trigger check_skill_category before update of category on drums.skills
  for each row execute function drums.check_skill_category();

-- 3. Save name, category and steps in one transaction: all or nothing.
create function drums.save_skill(p_skill bigint, p_name text, p_category text, p_steps jsonb)
returns void language plpgsql as $$
begin
  update drums.skills set name = trim(p_name), category = p_category
  where id = p_skill and user_id = auth.uid();
  if not found then
    raise exception 'drums: skill not found';
  end if;
  perform drums.save_steps(p_skill, p_steps);
end
$$;

grant execute on function drums.save_skill(bigint, text, text, jsonb) to authenticated, service_role;
