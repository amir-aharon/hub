begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- User u: an open cycle (last month's label, so the review is due) with
-- tech_a, coord_a, coord_b, time_a; backlog and passed-on skills around it.
insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000000051', 'd1@example.local');
\set u '''00000000-0000-0000-0000-000000000051'''
insert into core.settings (user_id, key, value) values (:u, 'timezone', 'UTC');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000051","role":"authenticated"}', true);

create function pg_temp.sid(p text) returns bigint language sql as
  $$ select id from drums.skills where user_id = '00000000-0000-0000-0000-000000000051' and name = p $$;
create function pg_temp.step(p text, pos int) returns bigint language sql as
  $$ select st.id from drums.skill_steps st join drums.skills s on s.id = st.skill_id
     where s.user_id = '00000000-0000-0000-0000-000000000051' and s.name = p and st.position = pos $$;

insert into drums.skills (user_id, name, category, state) values
  (:u, 'tech_a', 'technique', 'in_progress'),
  (:u, 'coord_a', 'coordination', 'in_progress'),
  (:u, 'coord_b', 'coordination', 'in_progress'),
  (:u, 'time_a', 'time_feel', 'in_progress'),
  (:u, 'back_c', 'coordination', 'backlog'),
  (:u, 'back_t', 'technique', 'backlog'),
  (:u, 'back_f', 'time_feel', 'backlog'),
  (:u, 'nosteps_t', 'technique', 'backlog'),
  (:u, 'passed_c', 'coordination', 'passed_on');
insert into drums.skill_steps (user_id, skill_id, position, title)
select :u, s.id, p, 'step ' || p
from drums.skills s cross join generate_series(1, 2) p
where s.user_id = :u and s.name <> 'nosteps_t';

insert into drums.cycles (user_id, label_month, started_on)
values (:u, (date_trunc('month', core.local_today(:u)) - interval '1 month')::date, core.local_today(:u) - 20);
insert into drums.cycle_skills (user_id, cycle_id, skill_id)
select :u, c.id, s.id from drums.cycles c, drums.skills s
where c.user_id = :u and s.user_id = :u and s.name in ('tech_a', 'coord_a', 'coord_b', 'time_a');

-- Sessions on active skills
select throws_ok(
  format('insert into drums.sessions (user_id, played_on, skill_id, step_id, minutes) values (%L, %L, %s, null, 20)',
         :u, core.local_today(:u), pg_temp.sid('coord_a')),
  'P0001', 'drums: step required for an active skill', 'active skill session needs a step');

select throws_ok(
  format('insert into drums.sessions (user_id, played_on, skill_id, step_id, minutes) values (%L, %L, %s, %s, 20)',
         :u, core.local_today(:u), pg_temp.sid('coord_a'), pg_temp.step('tech_a', 1)),
  'P0001', 'drums: step belongs to another skill', 'step from another skill is rejected');

select lives_ok(
  format('insert into drums.sessions (user_id, played_on, skill_id, step_id, minutes) values (%L, %L, %s, %s, 20)',
         :u, core.local_today(:u) - 2, pg_temp.sid('tech_a'), pg_temp.step('tech_a', 1)),
  'active skill session with its own step is accepted');

-- Exploring opens only when every cycle skill of the category is done (Review Focus 2)
select throws_like(
  format('insert into drums.sessions (user_id, played_on, skill_id, step_id, minutes) values (%L, %L, %s, null, 15)',
         :u, core.local_today(:u), pg_temp.sid('back_c')),
  '%not active or exploring%', 'backlog skill refused while its category is locked');

select drums.mark_done(pg_temp.sid('coord_a'));
select throws_like(
  format('insert into drums.sessions (user_id, played_on, skill_id, step_id, minutes) values (%L, %L, %s, null, 15)',
         :u, core.local_today(:u), pg_temp.sid('back_c')),
  '%not active or exploring%', 'still refused with one of two coordination skills done');

select drums.mark_done(pg_temp.sid('coord_b'));
select lives_ok(
  format('insert into drums.sessions (user_id, played_on, skill_id, step_id, minutes) values (%L, %L, %s, null, 15)',
         :u, core.local_today(:u), pg_temp.sid('back_c')),
  'exploring opens when every coordination skill is done (no step needed)');

select throws_like(
  format('insert into drums.sessions (user_id, played_on, skill_id, step_id, minutes) values (%L, %L, %s, null, 15)',
         :u, core.local_today(:u), pg_temp.sid('passed_c')),
  '%not active or exploring%', 'passed_on skill cannot be logged while exploring');

-- Steps (Review Focus 3)
select throws_ok(
  format('delete from drums.skill_steps where id = %s', pg_temp.step('tech_a', 1)),
  'P0001', 'drums: step has sessions; rename or move it instead', 'step with sessions cannot be deleted');

create temp table kept as select pg_temp.step('tech_a', 1) as s1, pg_temp.step('tech_a', 2) as s2;
select drums.save_steps(pg_temp.sid('tech_a'), jsonb_build_array(
  jsonb_build_object('title', 'new first'),
  jsonb_build_object('id', (select s1 from kept), 'title', 'step 1'),
  jsonb_build_object('id', (select s2 from kept), 'title', 'step 2')));
select is((select step_id from drums.sessions where skill_id = pg_temp.sid('tech_a')), (select s1 from kept),
  'inserting a step keeps old sessions on the same step_id');
select is((select position from drums.skill_steps where id = (select s1 from kept)), 2,
  'the old first step moved to position 2');
select throws_ok(
  format('select drums.save_steps(%s, %L::jsonb)', pg_temp.sid('tech_a'), '[{"title":"only one"}]'),
  'P0001', 'drums: step has sessions; rename or move it instead', 'save_steps cannot drop a used step');

-- The review (start_cycle)
update drums.cycles set label_month = (date_trunc('month', core.local_today(:u)) + interval '1 month')::date
where user_id = :u and reviewed_on is null;
select throws_like(
  format('select drums.start_cycle(%L::jsonb, %L::bigint[])',
         jsonb_build_object(pg_temp.sid('tech_a')::text, 'extended', pg_temp.sid('time_a')::text, 'extended'),
         array[pg_temp.sid('back_c')]),
  '%review not due until%', 'start_cycle rejects before due_on');
update drums.cycles set label_month = (date_trunc('month', core.local_today(:u)) - interval '1 month')::date
where user_id = :u and reviewed_on is null;

select throws_like('select drums.start_cycle(''{}''::jsonb, ''{}''::bigint[])',
  '%choose done, extend or back to backlog%', 'start_cycle requires an outcome for every not-done skill');

select throws_like(
  format('select drums.start_cycle(%L::jsonb, %L::bigint[])',
         jsonb_build_object(pg_temp.sid('tech_a')::text, 'extended', pg_temp.sid('time_a')::text, 'extended'), '{}'),
  '%need 3–4 skills%', 'start_cycle rejects 2 skills');

select throws_like(
  format('select drums.start_cycle(%L::jsonb, %L::bigint[])',
         jsonb_build_object(pg_temp.sid('tech_a')::text, 'extended', pg_temp.sid('time_a')::text, 'backlog'),
         array[pg_temp.sid('back_c'), pg_temp.sid('back_t')]),
  '%need 3–4 skills%', 'start_cycle rejects a missing category');

select throws_like(
  format('select drums.start_cycle(%L::jsonb, %L::bigint[])',
         jsonb_build_object(pg_temp.sid('tech_a')::text, 'extended', pg_temp.sid('time_a')::text, 'extended'),
         array[pg_temp.sid('nosteps_t'), pg_temp.sid('back_c')]),
  '%picks must be backlog skills with at least one step%', 'start_cycle rejects a pick without steps');

select lives_ok(
  format('select drums.start_cycle(%L::jsonb, %L::bigint[])',
         jsonb_build_object(pg_temp.sid('tech_a')::text, 'extended', pg_temp.sid('time_a')::text, 'backlog'),
         array[pg_temp.sid('back_c'), pg_temp.sid('back_f')]),
  'start_cycle accepts 3 skills covering every category');

select is((select label_month from drums.cycles where user_id = :u and reviewed_on is null),
  date_trunc('month', core.local_today(:u))::date,
  'start_cycle labels the month after the closed one, even when late');
select is((select state from drums.skills where id = pg_temp.sid('time_a')), 'backlog', 'backlog outcome applied');
select is((select state from drums.skills where id = pg_temp.sid('back_c')), 'in_progress', 'pick is now in progress');

-- Logging a pre-review date after the review (Review Focus 1)
select lives_ok(
  format('insert into drums.sessions (user_id, played_on, skill_id, step_id, minutes) values (%L, %L, %s, %s, 20)',
         :u, core.local_today(:u) - 1, pg_temp.sid('time_a'), pg_temp.step('time_a', 1)),
  'session after review for a pre-review date is accepted');
select lives_ok(
  format('update drums.sessions set minutes = 25, played_on = played_on - 1 where skill_id = %s', pg_temp.sid('tech_a')),
  'an older session can still be edited and re-dated within its cycle');

-- undo_done
select drums.mark_done(pg_temp.sid('back_c'));
select drums.undo_done(pg_temp.sid('back_c'));
select is((select state from drums.skills where id = pg_temp.sid('back_c')), 'in_progress', 'undo_done restores in_progress');
select is((select done_on from drums.skills where id = pg_temp.sid('back_c')), null, 'undo_done clears done_on');

-- First use: a user with no cycles gets the current month
insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000000052', 'd2@example.local');
\set u2 '''00000000-0000-0000-0000-000000000052'''
insert into core.settings (user_id, key, value) values (:u2, 'timezone', 'UTC');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000052","role":"authenticated"}', true);
insert into drums.skills (user_id, name, category) values
  (:u2, 'a', 'technique'), (:u2, 'b', 'coordination'), (:u2, 'c', 'time_feel');
insert into drums.skill_steps (user_id, skill_id, position, title)
select :u2, id, 1, 'only' from drums.skills where user_id = :u2;
select lives_ok(
  format('select drums.start_cycle(null, %L::bigint[])',
         (select array_agg(id) from drums.skills where user_id = :u2)),
  'first start_cycle needs no outcomes');
select is((select label_month from drums.cycles where user_id = :u2),
  date_trunc('month', core.local_today(:u2))::date, 'first start_cycle labels the current month');


-- Review fixes: user u3 with one skill per category in an open cycle
insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000000053', 'd5@example.local');
\set u3 '''00000000-0000-0000-0000-000000000053'''
insert into core.settings (user_id, key, value) values (:u3, 'timezone', 'UTC');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000053","role":"authenticated"}', true);
insert into drums.skills (user_id, name, category, state) values
  (:u3, 'f_t', 'technique', 'in_progress'), (:u3, 'f_c', 'coordination', 'in_progress'),
  (:u3, 'f_f', 'time_feel', 'in_progress'), (:u3, 'f_b', 'technique', 'backlog');
insert into drums.skill_steps (user_id, skill_id, position, title)
select :u3, s.id, p, 'step ' || p from drums.skills s cross join generate_series(1, 2) p where s.user_id = :u3;
insert into drums.cycles (user_id, label_month, started_on)
values (:u3, date_trunc('month', core.local_today(:u3))::date, core.local_today(:u3) - 5);
insert into drums.cycle_skills (user_id, cycle_id, skill_id)
select :u3, c.id, s.id from drums.cycles c, drums.skills s
where c.user_id = :u3 and s.user_id = :u3 and s.name in ('f_t', 'f_c', 'f_f');
insert into drums.sessions (user_id, played_on, skill_id, step_id, minutes)
select :u3, core.local_today(:u3), s.id, st.id, 20
from drums.skills s join drums.skill_steps st on st.skill_id = s.id and st.position = 2
where s.user_id = :u3 and s.name = 'f_t';
select drums.mark_done((select id from drums.skills where user_id = :u3 and name = 'f_t'));
select is(drums.session_kind(:u3, (select id from drums.skills where user_id = :u3 and name = 'f_t'), core.local_today(:u3)),
  'active', 'the session logged on the day a skill is marked done stays active');
select is((select explored_count from drums.pool where name = 'f_t' and user_id = :u3), 0,
  'the finishing session is not counted as exploring');
select is(drums.session_kind(:u3, (select id from drums.skills where user_id = :u3 and name = 'f_b'), core.local_today(:u3)),
  'exploring', 'other skills of the category open for exploring on the done day');

select throws_ok(
  format('update drums.skills set category = %L where user_id = %L and name = %L', 'coordination', :u3, 'f_t'),
  'P0001', 'drums: category is fixed once a skill has been in a month', 'category of a skill that has been in a cycle cannot change');
select lives_ok(
  format('update drums.skills set category = %L where user_id = %L and name = %L', 'time_feel', :u3, 'f_b'),
  'category of a never-picked backlog skill can change');

select throws_ok(
  format('select drums.save_skill(%s, %L, %L, %L::jsonb)',
         (select id from drums.skills where user_id = :u3 and name = 'f_t'), 'renamed', 'technique',
         jsonb_build_array(jsonb_build_object('title', 'only'))),
  'P0001', 'drums: step has sessions; rename or move it instead', 'save_skill refuses removing a used step');
select is((select count(*)::int from drums.skills where user_id = :u3 and name = 'renamed'), 0,
  'a refused save_skill leaves the name unchanged');
select lives_ok(
  format('select drums.save_skill(%s, %L, %L, %L::jsonb)',
         (select id from drums.skills where user_id = :u3 and name = 'f_b'), 'f_b2', 'technique',
         jsonb_build_array(jsonb_build_object('title', 'a'), jsonb_build_object('title', 'b'))),
  'save_skill renames and replaces steps together');
select is((select count(*)::int from drums.skill_steps st join drums.skills s on s.id = st.skill_id
           where s.user_id = :u3 and s.name = 'f_b2'), 2, 'save_skill saved the steps');

-- Chat connector: owner-parameterised saves, run as the server side does (service_role, no auth.uid()).
select set_config('request.jwt.claims', '', true);
set local role service_role;
select drums.save_skill_for(:u3, (select id from drums.skills where user_id = :u3 and name = 'f_b2'), 'f_owner', 'technique',
  jsonb_build_array(jsonb_build_object('title', 'x'), jsonb_build_object('title', 'y'), jsonb_build_object('title', 'z')));
reset role;
select results_eq(
  format('select s.name, s.category, st.position, st.title from drums.skills s join drums.skill_steps st on st.skill_id = s.id where s.user_id = %L and s.name = %L order by st.position', :u3, 'f_owner'),
  $$ values ('f_owner', 'technique', 1, 'x'), ('f_owner', 'technique', 2, 'y'), ('f_owner', 'technique', 3, 'z') $$,
  'save_skill_for saves name, category and steps for the given owner');

select throws_ok(
  format('select drums.save_skill_for(%L, %s, %L, %L, %L::jsonb)', :u3,
         (select id from drums.skills where user_id = :u3 and name = 'f_t'), 'renamed', 'technique',
         jsonb_build_array(jsonb_build_object('title', 'only'))),
  'P0001', 'drums: step has sessions; rename or move it instead', 'save_skill_for refuses removing a used step');
select is((select count(*)::int from drums.skills where user_id = :u3 and name = 'renamed'), 0,
  'a refused save_skill_for leaves the name unchanged');

select throws_ok(
  format('select drums.save_skill_for(%L, %s, %L, %L, %L::jsonb)', '00000000-0000-0000-0000-000000000051',
         (select id from drums.skills where user_id = :u3 and name = 'f_owner'), 'stolen', 'technique', '[]'),
  'P0001', 'drums: skill not found', 'save_skill_for refuses another owner''s skill');

-- The site: a signed-in user goes through the wrappers and cannot reach the *_for functions.
select id as owned from drums.skills where user_id = :u3 and name = 'f_owner' \gset
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000053","role":"authenticated"}', true);
set local role authenticated;
select lives_ok(
  format('select drums.save_skill(%s, %L, %L, %L::jsonb)', :owned, 'f_site', 'technique',
         jsonb_build_array(jsonb_build_object('title', 'q'))),
  'site save_skill still works through the wrapper');
select throws_ok(
  format('select drums.save_skill_for(%L, %s, %L, %L, %L::jsonb)', :u3, :owned, 'nope', 'technique', '[]'),
  '42501', 'permission denied for function save_skill_for', 'authenticated cannot execute save_skill_for');
select throws_ok(
  format('select drums.save_steps_for(%L, %s, %L::jsonb)', :u3, :owned, '[]'),
  '42501', 'permission denied for function save_steps_for', 'authenticated cannot execute save_steps_for');
reset role;
select is((select name from drums.skills where id = :owned), 'f_site', 'the site save went through');

select * from finish();
rollback;
