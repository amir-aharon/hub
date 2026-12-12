begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- User u: three cycles. X is in all three (month 3), Y skips the middle one (month 1).
insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000000061', 'd3@example.local');
\set u '''00000000-0000-0000-0000-000000000061'''
insert into core.settings (user_id, key, value) values (:u, 'timezone', 'Pacific/Kiritimati');

create function pg_temp.sid(p text) returns bigint language sql as
  $$ select id from drums.skills where user_id = '00000000-0000-0000-0000-000000000061' and name = p $$;

insert into drums.skills (user_id, name, category, state) values
  (:u, 'X', 'technique', 'in_progress'),
  (:u, 'Y', 'coordination', 'in_progress'),
  (:u, 'Z', 'time_feel', 'in_progress'),
  (:u, 'W', 'technique', 'backlog');
insert into drums.skill_steps (user_id, skill_id, position, title)
select :u, id, 1, 'one' from drums.skills where user_id = :u;

insert into drums.cycles (user_id, label_month, started_on, reviewed_on) values
  (:u, (date_trunc('month', core.local_today(:u)) - interval '3 months')::date, core.local_today(:u) - 90, core.local_today(:u) - 60),
  (:u, (date_trunc('month', core.local_today(:u)) - interval '2 months')::date, core.local_today(:u) - 60, core.local_today(:u) - 30);
insert into drums.cycles (user_id, label_month, started_on) values
  (:u, (date_trunc('month', core.local_today(:u)) - interval '1 month')::date, core.local_today(:u) - 30);
insert into drums.cycle_skills (user_id, cycle_id, skill_id, outcome)
select :u, c.id, s.id, case when c.reviewed_on is null then null else 'extended' end
from drums.cycles c, drums.skills s
where c.user_id = :u and s.user_id = :u
  and (s.name in ('X', 'Z') or (s.name = 'Y' and c.label_month <> (date_trunc('month', core.local_today(:u)) - interval '2 months')::date));

select is((select month_n from drums.active_skills where skill_id = pg_temp.sid('X')), 3, 'month_n counts consecutive cycles');
select is((select month_n from drums.active_skills where skill_id = pg_temp.sid('Y')), 1, 'month_n restarts after a gap');

-- category_days (Review Focus 4: the user's local today, not the server's)
insert into drums.sessions (user_id, played_on, skill_id, step_id, minutes)
values (:u, core.local_today(:u) - 1, pg_temp.sid('X'), (select id from drums.skill_steps where skill_id = pg_temp.sid('X')), 20);
select is((select hit from drums.category_days where user_id = :u and day = core.local_today(:u) - 1 and category = 'technique'), true,
  'category_days marks the session''s category');
select is((select hit from drums.category_days where user_id = :u and day = core.local_today(:u) - 1 and category = 'coordination'), false,
  'category_days leaves other categories empty');
select is((select max(day) from drums.category_days where user_id = :u), core.local_today(:u), 'local today drives category_days');
select is((select count(*)::int from drums.category_days where user_id = :u), 365 * 3, 'category_days covers 365 days × 3 categories');
select is((select count(*)::int from drums.practice_days where user_id = :u), 365, 'practice_days has one row per day');

-- Exploring: X done → technique explores; a session on backlog W counts as exploring
update drums.skills set state = 'done', done_on = core.local_today(:u) where id = pg_temp.sid('X');
update drums.cycle_skills set outcome = 'done' where skill_id = pg_temp.sid('X')
  and cycle_id = (select id from drums.cycles where user_id = :u and reviewed_on is null);
insert into drums.sessions (user_id, played_on, skill_id, minutes) values (:u, core.local_today(:u), pg_temp.sid('W'), 10);
select is((select explored_count from drums.pool where skill_id = pg_temp.sid('W')), 1, 'pool.explored_count counts exploring sessions');
select is((select explored_count from drums.pool where skill_id = pg_temp.sid('X')), 0, 'pool.explored_count ignores active sessions');
select is((select category_exploring from drums.active_skills where skill_id = pg_temp.sid('X')), true, 'active_skills flags the exploring category');
select is((select jsonb_array_length(explored) from drums.active_skills where skill_id = pg_temp.sid('X')), 1, 'active_skills lists explored sessions');

-- Songs
insert into drums.songs (user_id, title) values (:u, 'empty'), (:u, 'needs W'), (:u, 'needs X');
insert into drums.song_skills (user_id, song_id, skill_id) values
  (:u, (select id from drums.songs where user_id = :u and title = 'needs W'), pg_temp.sid('W')),
  (:u, (select id from drums.songs where user_id = :u and title = 'needs X'), pg_temp.sid('X'));
select is((select ready from drums.song_status where user_id = :u and title = 'empty'), true, 'song with no skills is ready');
select is((select ready from drums.song_status where user_id = :u and title = 'needs W'), false, 'song with a backlog skill is blocked');
select is((select ready from drums.song_status where user_id = :u and title = 'needs X'), true, 'song with only done skills is ready');
select is((select unblocks from drums.pool where skill_id = pg_temp.sid('W')), array['needs W'], 'pool.unblocks lists blocked songs');
select is((select unblocks from drums.pool where skill_id = pg_temp.sid('X')), '{}'::text[], 'a done skill unblocks nothing');

-- open_cycle due date and weekend, for a December cycle
insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000000062', 'd4@example.local');
insert into drums.cycles (user_id, label_month, started_on)
values ('00000000-0000-0000-0000-000000000062', '2026-12-01', '2026-11-28');
select is((select due_on from drums.open_cycle where user_id = '00000000-0000-0000-0000-000000000062'), '2026-12-25'::date,
  'open_cycle.due_on is 7 days before the month ends');
select is((select weekend_start from drums.open_cycle where user_id = '00000000-0000-0000-0000-000000000062'), '2026-12-26'::date,
  'open_cycle weekend starts on the last Saturday');

-- cycle_summary
select is((select extended from drums.cycle_summary where user_id = :u and not open order by label_month limit 1),
  array['X', 'Y', 'Z'], 'cycle_summary lists extended skills');

select * from finish();
rollback;
