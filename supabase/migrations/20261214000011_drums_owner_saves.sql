-- Owner-parameterised skill saves for the chat connector, which runs as service_role
-- (no auth.uid()). The site keeps calling save_steps/save_skill, now thin wrappers.

create function drums.save_steps_for(p_user uuid, p_skill bigint, p_steps jsonb)
returns void language plpgsql as $$
declare
  e record;
begin
  if p_user is null or not exists (select 1 from drums.skills where id = p_skill and user_id = p_user) then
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
      values (p_user, p_skill, e.ord, trim(e.x->>'title'));
    end if;
  end loop;
end
$$;

create function drums.save_skill_for(p_user uuid, p_skill bigint, p_name text, p_category text, p_steps jsonb)
returns void language plpgsql as $$
begin
  update drums.skills set name = trim(p_name), category = p_category
  where id = p_skill and user_id = p_user;
  if not found then
    raise exception 'drums: skill not found';
  end if;
  perform drums.save_steps_for(p_user, p_skill, p_steps);
end
$$;

-- security definer so signed-in users can reach the *_for functions, but only ever
-- as themselves: the user is always auth.uid(), never a parameter.
create or replace function drums.save_steps(p_skill bigint, p_steps jsonb)
returns void language sql security definer set search_path = '' as $$
  select drums.save_steps_for(auth.uid(), p_skill, p_steps)
$$;

create or replace function drums.save_skill(p_skill bigint, p_name text, p_category text, p_steps jsonb)
returns void language sql security definer set search_path = '' as $$
  select drums.save_skill_for(auth.uid(), p_skill, p_name, p_category, p_steps)
$$;

-- The *_for functions trust p_user, so only the server side may call them.
revoke execute on function drums.save_steps_for(uuid, bigint, jsonb) from public, anon, authenticated;
revoke execute on function drums.save_skill_for(uuid, bigint, text, text, jsonb) from public, anon, authenticated;
grant execute on function drums.save_steps_for(uuid, bigint, jsonb) to service_role;
grant execute on function drums.save_skill_for(uuid, bigint, text, text, jsonb) to service_role;
