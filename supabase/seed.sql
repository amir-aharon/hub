-- Local-only sample data: ~4 weeks of a cut, relative to the current date.
-- Owner: owner@example.local / 00000000-0000-0000-0000-0000000000aa (log in via magic link; mail at http://127.0.0.1:54324)

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                        confirmation_token, recovery_token, email_change_token_new, email_change)
values ('00000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000000aa',
        'authenticated', 'authenticated', 'owner@example.local', '', now(),
        '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '');

insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values (gen_random_uuid(), '00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000000aa',
        '{"sub":"00000000-0000-0000-0000-0000000000aa","email":"owner@example.local","email_verified":true}',
        'email', now(), now(), now());

do $$
declare
  u uuid := '00000000-0000-0000-0000-0000000000aa';
  tz text := 'Asia/Jerusalem';
  today date := (now() at time zone 'Asia/Jerusalem')::date;
  d date;
  i int;
  w numeric := 84.0;
  meals text[] := array[
    'schnitzel, rice, salad, a bit of hummus',
    'chicken breast, potatoes, cooked vegetables',
    'shakshuka with 2 pitas',
    'meatballs in tomato sauce, white rice',
    'grilled chicken, couscous, salad',
    'beef stew, mashed potatoes',
    'pasta bolognese, big portion',
    'fish fillet, rice, salad'];
  lows int[]  := array[750, 550, 700, 650, 600, 700, 900, 550];
  highs int[] := array[1000, 750, 950, 900, 800, 950, 1250, 750];
  prot int[]  := array[45, 50, 30, 35, 50, 40, 35, 40];
  k int;
begin
  perform setseed(0.42);

  insert into core.settings (user_id, key, value) values
    (u, 'timezone', tz), (u, 'week_starts_on', '0'), (u, 'cut_start_date', (today - 27)::text);

  insert into core.targets (user_id, key, value, valid_from) values
    (u, 'goal_weight_kg', 76, today - 40),
    (u, 'target_rate_kg_per_week', 0.6, today - 40),
    (u, 'kcal_budget_daily', 2000, today - 40),
    (u, 'protein_g_daily', 150, today - 40),
    (u, 'pace_tolerance_kg_per_week', 0.25, today - 40);

  insert into nutrition.products (user_id, name, aliases, kcal_per_serving, protein_g_per_serving) values
    (u, 'shake', '{breakfast shake}', 160, 30),
    (u, 'protein bar', '{bar}', 200, 20),
    (u, 'protein pudding', '{pudding}', 140, 20);

  for i in reverse 27..0 loop
    d := today - i;

    -- breakfast shake every day
    insert into nutrition.food_entries (user_id, eaten_on, logged_at, description, product_id, servings, kcal_low, kcal_high, protein_g, kind)
    select u, d, d + time '07:30', 'shake', id, 1, 160, 160, 30, 'product' from nutrition.products where user_id = u and name = 'shake';

    -- 1-2 bars most days
    if random() < 0.8 then
      insert into nutrition.food_entries (user_id, eaten_on, logged_at, description, product_id, servings, kcal_low, kcal_high, protein_g, kind)
      select u, d, d + time '11:00', '2 bars', id, 2, 400, 400, 40, 'product' from nutrition.products where user_id = u and name = 'protein bar';
    end if;

    -- base lunch (skip today if before lunch is not modeled; keep it simple)
    k := 1 + floor(random() * 8)::int;
    insert into nutrition.food_entries (user_id, eaten_on, logged_at, description, servings, kcal_low, kcal_high, protein_g, kind)
    values (u, d, d + time '13:00', meals[k], 1, lows[k], highs[k], prot[k], 'estimate');

    -- occasional base dinner logged
    if random() < 0.3 and i > 0 then
      k := 1 + floor(random() * 8)::int;
      insert into nutrition.food_entries (user_id, eaten_on, logged_at, description, servings, kcal_low, kcal_high, protein_g, kind)
      values (u, d, d + time '19:30', meals[k], 1, lows[k], highs[k], prot[k], 'estimate');
    end if;

    -- weigh-ins: trend -0.5 kg/wk with noise, a 3-day gap 10-12 days ago, and none in the last 2 days
    w := w - 0.5 / 7;
    if not (i between 10 and 12) and i >= 2 and random() < 0.9 then
      insert into nutrition.weigh_ins (user_id, measured_at, weight_kg, source)
      values (u, (d + time '07:00') at time zone tz, round((w + (random() - 0.5) * 0.8)::numeric, 1), 'shortcut');
    end if;

    -- tag ~60% of past days, but leave the last 2 days of this week untagged
    if i > 2 and random() < 0.6 then
      insert into nutrition.day_tags (user_id, day, status)
      values (u, d, (array['deficit','deficit','deficit','even','surplus'])[1 + floor(random() * 5)::int]);
    end if;
  end loop;

  -- one meal still to estimate, today
  insert into nutrition.food_entries (user_id, eaten_on, logged_at, description, servings, kind)
  values (u, today, now(), 'late lunch at a cafe, not estimated yet', 1, 'pending');
end $$;
