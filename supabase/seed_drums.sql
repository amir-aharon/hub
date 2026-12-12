-- Local-only drums sample data: ~3 months, relative to today. Runs after seed.sql (owner user).
-- Cycles and states are inserted before sessions so the session trigger accepts them.

do $$
declare
  u uuid := '00000000-0000-0000-0000-0000000000aa';
  t date := core.local_today('00000000-0000-0000-0000-0000000000aa');
  m0 date := date_trunc('month', core.local_today('00000000-0000-0000-0000-0000000000aa'))::date;
  c1 bigint; c2 bigint; c3 bigint;
  sk record;
  r record;
  d date;
  i int := 0;
  n int;
  pos int;
  first_start date;
  step bigint;
begin
  -- Skills: name, category, final state, done_on, steps
  create temp table seed_skills (name text, category text, state text, done_on date, steps text[]) on commit drop;
  insert into seed_skills values
    ('Singles 16ths', 'technique', 'done', t - 10,
       array['140 comfortable', '155', '170', '180 with accents and ghosts']),
    ('RLRK fills', 'technique', 'backlog', null, '{}'),
    ('Paradiddles 140', 'technique', 'done', t - 40,
       array['100 even', '120 with accents', '140 with accents']),
    ('Doubles 150', 'technique', 'passed_on', null, array['120', '135', '150']),
    ('Triplet coordination', 'coordination', 'in_progress', null,
       array['snare triplets', 'accent on 1', 'random accents', 'random singles/doubles',
             'orchestrate on toms', 'add bass drum', 'add hi-hat']),
    ('RLKK linear', 'coordination', 'in_progress', null,
       array['slow on pad + kick', 'on kit at 80', 'at 100', 'as a fill', 'in a groove']),
    ('Samba foot ostinato', 'coordination', 'backlog', null,
       array['feet alone', 'with quarter hats', 'with snare backbeat', 'with ride', 'with comping', 'at 100']),
    ('Hi-hat foot quarters', 'coordination', 'done', t - 55,
       array['under 8ths', 'under 16ths', 'under a fill']),
    ('Half-time shuffle', 'time_feel', 'in_progress', null,
       array['ghost notes alone', 'full groove at 70', 'hold 3 min', 'hold 3 min with fills']),
    ('7/8 groove', 'time_feel', 'backlog', null,
       array['count it', 'ride only', 'full groove', 'with fills']),
    ('Click on 2 and 4', 'time_feel', 'done', t - 25,
       array['at 80', 'at 60', 'at 50 for 3 min']),
    ('Behind the beat', 'time_feel', 'backlog', null, '{}');

  insert into drums.skills (user_id, name, category, state, done_on)
  select u, name, category, state, done_on from seed_skills;

  insert into drums.skill_steps (user_id, skill_id, position, title)
  select u, s.id, x.ord, x.title
  from seed_skills ss
  join drums.skills s on s.user_id = u and s.name = ss.name
  cross join lateral unnest(ss.steps) with ordinality as x(title, ord);

  -- Cycles: two closed, one open.
  insert into drums.cycles (user_id, label_month, started_on, reviewed_on)
  values (u, (m0 - interval '2 months')::date, t - 85, t - 55) returning id into c1;
  insert into drums.cycles (user_id, label_month, started_on, reviewed_on)
  values (u, (m0 - interval '1 month')::date, t - 55, t - 25) returning id into c2;
  insert into drums.cycles (user_id, label_month, started_on)
  values (u, m0, t - 25) returning id into c3;

  insert into drums.cycle_skills (user_id, cycle_id, skill_id, outcome)
  select u, v.cycle_id, s.id, v.outcome
  from (values
    (c1, 'Paradiddles 140', 'extended'),
    (c1, 'Hi-hat foot quarters', 'done'),
    (c1, 'Samba foot ostinato', 'backlog'),
    (c1, 'Click on 2 and 4', 'extended'),
    (c2, 'Paradiddles 140', 'done'),
    (c2, 'RLKK linear', 'extended'),
    (c2, 'Click on 2 and 4', 'done'),
    (c2, 'Half-time shuffle', 'extended'),
    (c3, 'Singles 16ths', 'done'),
    (c3, 'Triplet coordination', null),
    (c3, 'RLKK linear', null),
    (c3, 'Half-time shuffle', null)
  ) as v(cycle_id, name, outcome)
  join drums.skills s on s.user_id = u and s.name = v.name;

  -- Active sessions: walk each day, each cycle skill that is active that day.
  -- Skip some days (gaps) and rotate skills; step climbs ~1 per 8 days with a regression every 5th session.
  for r in
    select s.id as skill_id, s.done_on, c.started_on, c.reviewed_on, cs.id as cs_id,
           (select count(*) from drums.skill_steps st where st.skill_id = s.id) as nsteps,
           (select min(c2x.started_on) from drums.cycle_skills cs2 join drums.cycles c2x on c2x.id = cs2.cycle_id
            where cs2.skill_id = s.id) as life_start
    from drums.cycle_skills cs
    join drums.cycles c on c.id = cs.cycle_id
    join drums.skills s on s.id = cs.skill_id
    where cs.user_id = u
    order by c.started_on, s.id
  loop
    d := r.started_on;
    while d < coalesce(r.reviewed_on, t + 1) and (r.done_on is null or d < r.done_on) loop
      i := i + 1;
      if (extract(doy from d)::int % 9) not in (4, 5) and (i % 3) <> 0 then
        pos := least(r.nsteps, 1 + (d - r.life_start) / 8);
        if i % 5 = 0 and pos > 1 then
          pos := pos - 1;
        end if;
        select id into step from drums.skill_steps where skill_id = r.skill_id and position = pos;
        insert into drums.sessions (user_id, played_on, skill_id, step_id, minutes, note)
        values (u, d, r.skill_id, step, 10 + 5 * (i % 5),
                case when i % 5 = 0 then 'weak day, went back a step'
                     when i % 7 = 0 then 'solid by the end' end);
      end if;
      d := d + 1;
    end loop;
  end loop;

  -- Exploring technique after Singles was done (t - 10).
  insert into drums.sessions (user_id, played_on, skill_id, step_id, minutes, note)
  select u, v.d, s.id, null, v.m, v.note
  from (values
    (t - 8, 'RLRK fills', 15, 'fun, sloppy'),
    (t - 5, 'RLRK fills', 10, null),
    (t - 3, 'Paradiddles 140', 10, 'paradiddle-diddles')
  ) as v(d, name, m, note)
  join drums.skills s on s.user_id = u and s.name = v.name;

  -- Songs
  insert into drums.songs (user_id, title, artist) values
    (u, 'Song A', 'Artist A'),
    (u, 'Song B', 'Artist B'),
    (u, 'Song C', 'Artist C'),
    (u, 'Song D', 'Artist D');

  insert into drums.song_skills (user_id, song_id, skill_id)
  select u, so.id, s.id
  from (values
    ('Song A', 'Paradiddles 140'),
    ('Song A', 'Click on 2 and 4'),
    ('Song B', 'Triplet coordination'),
    ('Song B', 'Singles 16ths'),
    ('Song C', 'RLRK fills'),
    ('Song C', '7/8 groove')
  ) as v(song, skill)
  join drums.songs so on so.user_id = u and so.title = v.song
  join drums.skills s on s.user_id = u and s.name = v.skill;
end
$$;
