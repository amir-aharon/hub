-- Replace a skill's step list in one transaction: keep ids that are listed (renamed and
-- re-positioned), insert new ones, delete the rest (the step-delete trigger refuses used steps).
-- p_steps: [{"id": 12, "title": "..."}, {"title": "new step"}] in the wanted order.
create function drums.save_steps(p_skill bigint, p_steps jsonb)
returns void language plpgsql as $$
declare
  u uuid := auth.uid();
  e record;
begin
  if not exists (select 1 from drums.skills where id = p_skill and user_id = u) then
    raise exception 'drums: skill not found';
  end if;

  delete from drums.skill_steps st
  where st.skill_id = p_skill
    and st.id not in (
      select (x->>'id')::bigint from jsonb_array_elements(coalesce(p_steps, '[]'::jsonb)) x
      where x ? 'id' and x->>'id' is not null);

  for e in
    select x, ord from jsonb_array_elements(coalesce(p_steps, '[]'::jsonb)) with ordinality as a(x, ord)
  loop
    if coalesce(trim(e.x->>'title'), '') = '' then
      raise exception 'drums: a step needs a title';
    end if;
    if e.x ? 'id' and e.x->>'id' is not null then
      update drums.skill_steps set position = e.ord, title = trim(e.x->>'title')
      where id = (e.x->>'id')::bigint and skill_id = p_skill;
    else
      insert into drums.skill_steps (user_id, skill_id, position, title)
      values (u, p_skill, e.ord, trim(e.x->>'title'));
    end if;
  end loop;
end
$$;

grant execute on function drums.save_steps(bigint, jsonb) to authenticated, service_role;
