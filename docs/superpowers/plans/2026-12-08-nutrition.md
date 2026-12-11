# Nutrition v1 (the cut) + shared core: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the first hub module (the cut) and the shared core it needs. Logging happens by chat in the Claude app plus a weight Shortcut. Viewing happens in an installable web app and a Scriptable widget.

**Architecture:** Supabase Postgres holds a `core` schema (settings, versioned targets, date helpers) and a `nutrition` schema (facts only). Every KPI is a SQL view. Three Supabase Edge Functions run server-side as the single owner: `mcp` (the Claude connector), `weigh` (the Shortcut) and `widget` (Scriptable). They read the views and never compute KPIs themselves. The Vite/React web app reads the same views through supabase-js under a magic-link session.

**Tech Stack:** Supabase (Postgres 15+, Auth, Edge Functions/Deno), the Supabase CLI via `npx supabase`, pgTAP (`supabase test db`), the TypeScript MCP SDK (`npm:@modelcontextprotocol/sdk`, stateless Streamable HTTP), Vite + React + TypeScript + Tailwind + `vite-plugin-pwa`, Recharts, Vitest + Testing Library, Scriptable, Cloudflare Pages (`npx wrangler`).

**Spec:** [docs/modules/nutrition.md](../../modules/nutrition.md) (context: [docs/core.md](../../core.md), [docs/working-on-a-module.md](../../working-on-a-module.md))

## Global Constraints

- Every table has `user_id uuid not null default auth.uid() references auth.users(id) on delete cascade`, RLS enabled, and one "own rows" policy `using (user_id = auth.uid()) with check (user_id = auth.uid())`. Clients never send `user_id`.
- Server-side functions use the service-role client and **always** set `user_id = OWNER_ID` on writes and filter `user_id = OWNER_ID` on reads.
- KPIs live only in views created `with (security_invoker = true)`. TypeScript never recomputes a KPI. It only formats view rows.
- Schema changes only through new files in `supabase/migrations/`. Never edit an applied migration.
- A "day" is a local date in the user's `timezone` setting. Never use the server's UTC date for `eaten_on`, `day` or "today".
- Units: kg, kcal, grams. `target_rate_kg_per_week` is a **positive** loss per week (e.g. `0.6`). The observed `rate_kg_wk` is signed, negative when losing.
- Day thresholds: midpoint ≤ budget − 100 → `deficit`. |midpoint − budget| ≤ 100 → `even`. Midpoint > budget + 100 → `surplus`.
- Nothing is pushed to the user. Warnings only appear in the widget, the dashboard and connector replies.
- Status-line format after every write (exact separators ` · `): `82.1 · avg 82.4 · ↓0.6/wk · ~11 wks to 76 · week +3 · 1 day to confirm`.
- Web: dark theme, mobile-first, installable PWA. One charting library (Recharts).
- Site at `hub.amiraharon.com` on Cloudflare Pages. Supabase project on the free plan.
- Secrets never go in git. Local function secrets live in `supabase/functions/.env.local` (gitignored). Production uses `supabase secrets set`.
- **Spec deviation (planner's call):** `cut_start_date` lives in `core.settings` rather than `core.targets`, because it's a date and not a versioned number. Add a line to the spec saying so in Task 1.

## Review Focus

1. **Logging just after local midnight** (e.g. 00:30 in the user's timezone, still "yesterday" in UTC). The entry lands on the local date. Owner: Task 1 (`local_today` test) and Task 7 (`log_food` default date test).
2. **A weight typo** (`821`, `8.21`). It's rejected with a clear message and nothing is stored. Valid range is 30–250 kg. Owner: Task 6 (`weigh`) and Task 7 (`log_weight`).
3. **A fresh install with no data.** Views return null KPIs instead of erroring, and the status line, the widget JSON and the web screens show "no weigh-ins yet" instead of crashing. Owner: Tasks 3, 5 and 9.
4. **Tagging the same day twice.** The second tag replaces the first (upsert), with no duplicate-key error. Owner: Task 2 (unique constraint) and Task 7 (`tag_day` test).
5. **A target changed mid-week.** Past days keep the budget that applied on that day (`valid_from`), so their provisional status doesn't change after the fact. Owner: Task 2 (`daily_summary` test).

---

## File Structure

```
package.json                     root: workspaces ["web"], devDeps supabase, vitest
vitest.config.ts                 root tests: tests/**
.gitignore                       node_modules, dist, .env*, supabase/.temp, supabase/functions/.env.local
supabase/config.toml             api schemas incl. core, nutrition; verify_jwt=false for mcp/weigh/widget
supabase/migrations/
  20261208000001_core.sql
  20261208000002_nutrition_tables.sql
  20261208000003_nutrition_day_views.sql
  20261208000004_nutrition_weight_views.sql
supabase/seed.sql                4 weeks of realistic data relative to current date
supabase/tests/
  core.test.sql
  nutrition_days.test.sql
  nutrition_weight.test.sql
supabase/functions/_shared/
  auth.ts                        token checks (pure)
  status.ts                      formatStatus (pure)
  validate.ts                    weight range + date parsing (pure)
  db.ts                          service-role client + OWNER_ID
  queries.ts                     reads of views shared by all three functions
supabase/functions/weigh/index.ts
supabase/functions/widget/index.ts
supabase/functions/mcp/index.ts      transport + secret-in-path check
supabase/functions/mcp/tools.ts      tool definitions and handlers
tests/unit/*.test.ts             pure _shared modules
tests/integration/*.test.ts      HTTP against `supabase functions serve`
web/                             Vite app (Tasks 8–10)
  src/lib/supabase.ts, src/lib/format.ts
  src/ui/*                       UI kit
  src/app/{App.tsx,Login.tsx,Shell.tsx}
  src/modules/nutrition/{Today.tsx,Progress.tsx,Edit.tsx,queries.ts}
widget/hub-widget.js             Scriptable script
docs/modules/nutrition.md         gets setup, Shortcut and deploy sections
```

---

### Task 1: Repo scaffold and `core` schema

**Files:**
- Create: `package.json`, `vitest.config.ts`, `.gitignore`, `supabase/config.toml` (via `npx supabase init`, then edit), `supabase/migrations/20261208000001_core.sql`
- Test: `supabase/tests/core.test.sql`
- Modify: `docs/modules/nutrition.md` (one line: cut_start_date lives in core.settings)

**Interfaces:**
- Produces:
  - `core.settings(user_id, key text, value text, primary key(user_id, key))`. Keys: `timezone` (IANA), `week_starts_on` (`'0'`=Sun … `'6'`), `cut_start_date` (ISO date).
  - `core.targets(id bigint identity, user_id, key text, value numeric not null, valid_from date not null, created_at timestamptz default now(), unique(user_id, key, valid_from))`. Keys: `goal_weight_kg`, `target_rate_kg_per_week`, `kcal_budget_daily`, `protein_g_daily`.
  - `core.setting(p_user uuid, p_key text, p_default text) returns text` (stable)
  - `core.local_today(p_user uuid) returns date`: `(now() at time zone core.setting(p_user,'timezone','UTC'))::date`
  - `core.target_at(p_user uuid, p_key text, p_day date) returns numeric`: value of the row with the greatest `valid_from <= p_day`, else null
  - `core.week_start(p_user uuid, p_day date) returns date`: the most recent day ≤ `p_day` whose dow = `week_starts_on` (default `'1'`)
  - Grants: `usage` on schema and `select, insert, update, delete` on tables to `authenticated` and `service_role`. `execute` on the functions. `config.toml` `[api] schemas` includes `core`.

- [ ] **Step 1: Scaffold.** `npm init -y`, `npm i -D supabase vitest`, `npx supabase init`. Set `"workspaces": ["web"]` and scripts `"test:db": "supabase test db"`, `"test": "vitest run"`. Write `.gitignore`. Add `core, nutrition` to `[api] schemas` and `extra_search_path`. Add `[functions.mcp] verify_jwt = false`, and the same for `weigh` and `widget`.
- [ ] **Step 2: Write the failing test** `supabase/tests/core.test.sql` (pgTAP, `begin; create extension if not exists pgtap with schema extensions; select plan(7); … select * from finish(); rollback;`). Insert a user into `auth.users` (id `'00000000-0000-0000-0000-000000000001'`). Assertions:
  - `has_table('core','settings')`, `has_table('core','targets')`
  - With `timezone='Pacific/Kiritimati'` (UTC+14): `core.local_today(u) = (now() at time zone 'Pacific/Kiritimati')::date`. **(Review Focus 1)**
  - Targets `kcal_budget_daily` 2000 valid_from `today-10` and 1800 valid_from `today-3`: `target_at(u,'kcal_budget_daily',today-5)=2000`, `target_at(u,'kcal_budget_daily',today)=1800`, `target_at(u,'kcal_budget_daily',today-20) is null`. **(Review Focus 5)**
  - With `week_starts_on='0'`: `core.week_start(u, date '2026-12-10') = date '2026-12-06'` (Thu → Sun).
  - RLS: `set local role authenticated; set local request.jwt.claims = '{"sub":"<other uuid>"}'` → `select count(*) from core.targets` = 0.
- [ ] **Step 3: Run it to make sure it fails.** `npx supabase start && npx supabase test db`. Expected: FAIL (`relation core.settings does not exist`).
- [ ] **Step 4: Write `20261208000001_core.sql`** with the tables, RLS, policies, functions and grants above.
- [ ] **Step 5: Run it to make sure it passes.** `npx supabase db reset && npx supabase test db`. Expected: `core.test.sql .. ok`.
- [ ] **Step 6: Commit.** `git add -A && git commit -m "feat(core): scaffold supabase project and core schema"`

### Task 2: Nutrition tables and day views

**Files:**
- Create: `supabase/migrations/20261208000002_nutrition_tables.sql`, `supabase/migrations/20261208000003_nutrition_day_views.sql`
- Test: `supabase/tests/nutrition_days.test.sql`

**Interfaces:**
- Consumes: `core.*` from Task 1.
- Produces tables (all with the Global Constraints `user_id`/RLS, `id bigint identity`, `created_at`):
  - `nutrition.products(name text not null, aliases text[] not null default '{}', kcal_per_serving numeric not null, protein_g_per_serving numeric not null, active bool not null default true, unique(user_id, name))`
  - `nutrition.food_entries(eaten_on date not null, logged_at timestamptz not null default now(), description text not null, product_id bigint null references nutrition.products, servings numeric not null default 1, kcal_low numeric not null, kcal_high numeric not null, protein_g numeric not null, kind text not null check (kind in ('product','estimate')), check (kcal_low <= kcal_high))`
  - `nutrition.weigh_ins(measured_at timestamptz not null default now(), weight_kg numeric not null check (weight_kg between 30 and 250), source text not null check (source in ('shortcut','chat','web')))`
  - `nutrition.day_tags(day date not null, status text not null check (status in ('deficit','even','surplus')), note text, unique(user_id, day))`
- Produces views (`security_invoker`):
  - `nutrition.daily_summary(user_id, day, kcal_low, kcal_mid, kcal_high, protein_g, budget, provisional_status, tag_status, status, confirmed)`. One row per day that has entries or a tag, up to `local_today`. `kcal_mid = (low+high)/2` summed. `budget = core.target_at(user_id,'kcal_budget_daily',day)`. `provisional_status` uses the threshold rule (null when there are no entries or no budget). `status = coalesce(tag_status, provisional_status)`. `confirmed = tag_status is not null`.
  - `nutrition.today(user_id, day, budget, kcal_low, kcal_mid, kcal_high, space_left, space_left_low, space_left_high, protein_g, protein_target)`. One row per user that has any `core.targets` row, even with no entries today (zeros). `space_left = budget - kcal_mid`, `space_left_low = budget - kcal_high`, `space_left_high = budget - kcal_low`.
  - `nutrition.week_balance(user_id, week_start, deficit, even, surplus, unconfirmed, balance)`. Grouped by `core.week_start`, counting `daily_summary.status`. `unconfirmed` counts rows with `confirmed = false and status is not null and day < local_today` (today is still in progress, so it isn't counted). `balance = deficit - surplus`.
  - Grants and `config.toml` schemas now include `nutrition`.

- [ ] **Step 1: Write the failing test** `nutrition_days.test.sql` with user u, budget 2000 valid from `today-30`, protein 150. Assertions:
  - Product entry 2 × (kcal 120, protein 25) → `kcal_low = kcal_high = 240` is stored as inserted (the tables accept it). An entry with `kcal_low 900, kcal_high 700` raises `check_violation`.
  - Day `today-2` with estimates totalling mid 1850 → `provisional_status='deficit'`. Mid 1950 → `'even'`. Mid 2150 → `'surplus'` (three separate days).
  - Tag `today-2` as `surplus` → `status='surplus'`, `confirmed=true`, `provisional_status` unchanged.
  - A second insert for the same day with `on conflict (user_id, day) do update` → one row, new status. **(Review Focus 4)**
  - Budget changed to 1500 valid_from `today`: the `today-2` row still has `budget=2000` and the same provisional status. **(Review Focus 5)**
  - `nutrition.today` returns 1 row with `kcal_mid = 0` and `space_left = budget` when nothing is logged today.
  - `week_balance` for the current week: `balance = deficit - surplus`, and an untagged provisional day earlier this week counts in `unconfirmed`. Today's entries don't count in `unconfirmed`.
  - Weigh-in of `821` raises `check_violation`. **(Review Focus 2, DB layer)**
- [ ] **Step 2: Run it to make sure it fails.** `npx supabase test db`. Expected: FAIL (`schema nutrition does not exist`).
- [ ] **Step 3: Write both migrations** with the tables, RLS, grants and views above.
- [ ] **Step 4: Run it to make sure it passes.** `npx supabase db reset && npx supabase test db`. Expected: both test files ok.
- [ ] **Step 5: Commit.** `git commit -am "feat(nutrition): tables and day views"` (add the new files first).

### Task 3: Weight, progress and warnings views

**Files:**
- Create: `supabase/migrations/20261208000004_nutrition_weight_views.sql`
- Test: `supabase/tests/nutrition_weight.test.sql`

**Interfaces:**
- Consumes: Tasks 1–2.
- Produces views (`security_invoker`):
  - `nutrition.weight_daily(user_id, day, weight_kg, avg_7d)`. `day` = local date of `measured_at`. `weight_kg` = the first weigh-in of that day. `avg_7d` = mean of `weight_kg` over days in `[day-6, day]`.
  - `nutrition.progress(user_id, latest_day, latest_weight, current_avg, rate_kg_wk, weigh_ins_14d, target_rate, goal_kg, eta_weeks, start_date, start_weight, budget_hint_kcal)`. One row per user with targets. All KPIs nullable.
  - `nutrition.pace_line(user_id, day, expected_kg)`
  - `nutrition.warnings(user_id, module text, priority int, code text, text text)`. `module='nutrition'`. Lower `priority` = more important.
- Definitions:
  - `current_avg` = `avg_7d` of the latest `weight_daily` row.
  - `rate_kg_wk` = `regr_slope(weight_kg, (day - date '2000-01-01'))*7` over days in `[today-13, today]`. Null if `weigh_ins_14d < 7`.
  - `eta_weeks` = `(current_avg - goal_kg) / (-rate_kg_wk)` when `rate_kg_wk < 0` and `current_avg > goal_kg`. `0` when `current_avg <= goal_kg`. Otherwise null (the UI shows "not losing").
  - `start_weight` = `avg_7d` on `start_date` (= setting `cut_start_date`), or the nearest later day with data.
  - `pace_line`: from `start_date`, `expected(d) = start_weight - Σ_{k=start_date+1..d} target_at(u,'target_rate_kg_per_week',k)/7`. Runs until `expected ≤ goal_kg` or 365 days, whichever comes first. A rate change bends the line and doesn't restart it.
  - `budget_hint_kcal`: computed only when the earliest weigh-in ≤ `today-13`. Let `r_now` = the rate over `[today-13, today]` and `r_prev` = the rate over `[today-20, today-7]` (each needs ≥ 7 days). If both `-r < target_rate - 0.15`: `round(((target_rate - (-r_now)) * 7700 / 7) / 50) * 50`. Otherwise null.
  - Warnings: `pace_behind` (priority 1) when `budget_hint_kcal` isn't null, with text `losing {-r_now:0.0}/wk vs {target:0.0} planned, budget probably ~{hint} too high`. `no_weigh_in` (priority 2) when `today - latest_day >= 3`, with text `no weigh-in for {n} days`. `unconfirmed` (priority 3) when the current week's `unconfirmed > 0`, with text `{n} day(s) to confirm` (`1 day` / `2 days`).

- [ ] **Step 1: Write the failing test** `nutrition_weight.test.sql`, using `generate_series` to insert one weigh-in per day for 21 days, descending exactly 0.1 kg/day from 85.0 at `today-20`. Goal 76, target rate 0.7, cut_start_date `today-20`. Assertions:
  - `weight_daily` uses the first of two same-day weigh-ins.
  - `progress.rate_kg_wk` ≈ −0.7 (`abs(rate + 0.7) < 0.001`). `eta_weeks` ≈ `(current_avg - 76)/0.7`.
  - The same data at target rate 1.0: `budget_hint_kcal = 350` (`(1.0-0.7)*1100 = 330` → nearest 50 = `350`). The warning `pace_behind` is present with priority 1.
  - At target rate 0.8 (gap exactly 0.1 < 0.15): `budget_hint_kcal is null`.
  - Only 5 weigh-ins → `rate_kg_wk is null`, `eta_weeks is null`. **(Review Focus 3)**
  - No weigh-ins at all, but targets exist → `progress` returns 1 row with null KPIs and no error. **(Review Focus 3)**
  - Last weigh-in `today-4` → warning `no_weigh_in` with text `no weigh-in for 4 days`.
  - `pace_line`: rate 0.7 from `today-20`, changed to 0.35 valid_from `today-6`. The `expected_kg` on `today` = `start_weight - 13*0.1 - 7*0.05` (days `today-19..today-7` at 0.1/day, then `today-6..today` at 0.05/day).
- [ ] **Step 2: Run it to make sure it fails.** `npx supabase test db`. Expected: FAIL (`relation nutrition.progress does not exist`).
- [ ] **Step 3: Write the migration.**
- [ ] **Step 4: Run it to make sure it passes.** `npx supabase db reset && npx supabase test db`. Expected: all 3 files ok.
- [ ] **Step 5: Commit.** `git commit -m "feat(nutrition): weight, progress, pace and warning views"`

### Task 4: Seed data

**Files:**
- Create: `supabase/seed.sql`

**Interfaces:**
- Produces a local owner user `owner@example.local`, id `00000000-0000-0000-0000-0000000000aa`. This is the `OWNER_ID` used locally in Tasks 5–7.

- [ ] **Step 1: Write `seed.sql`.** All dates are relative to `current_date`. Include: settings (`timezone='Asia/Jerusalem'` as a placeholder the user replaces at setup, `week_starts_on='0'`, `cut_start_date=current_date-27`), targets (goal 76, rate 0.6, budget 2000, protein 150), products (`shake` 160 kcal/30 g, `protein bar` 200/20 g with alias `bar`, `protein pudding` 140/20 g), 28 days of mixed product and estimate entries with realistic base-meal descriptions, ~22 weigh-ins with day-to-day noise trending −0.5 kg/wk and a 3-day gap, tags on about 60% of days, and 2 untagged days in the current week.
- [ ] **Step 2: Verify.** `npx supabase db reset`, then run `docker exec -i $(docker ps -qf name=supabase_db) psql -U postgres -c "select * from nutrition.progress; select * from nutrition.warnings; select * from nutrition.week_balance order by week_start desc limit 2;"`. Expected: a non-null `rate_kg_wk` near −0.5, an `eta_weeks` value, at least one `unconfirmed` warning, and plausible balances.
- [ ] **Step 3: Commit.** `git add supabase/seed.sql && git commit -m "feat(nutrition): realistic seed data"`

### Task 5: Shared function modules

**Files:**
- Create: `supabase/functions/_shared/{auth.ts,status.ts,validate.ts,db.ts,queries.ts}`
- Test: `tests/unit/{auth,status,validate}.test.ts`

**Interfaces:**
- Produces:
  - `auth.ts`: `tokenMatches(given: string | null, expected: string | undefined): boolean`. Constant-time comparison. False when either value is empty or missing. Pure, no imports, so it can be imported from both Node and Deno.
  - `validate.ts`: `parseWeight(input: unknown): { ok: true; kg: number } | { ok: false; error: string }`. Accepts numbers and numeric strings (comma decimal allowed: `"82,1"`). Rejects values outside 30–250 with the error `"weight must be between 30 and 250 kg (got 821)"`. Pure.
  - `status.ts`:
    ```ts
    export type StatusInput = {
      latestWeight: number | null; currentAvg: number | null; rateKgWk: number | null;
      etaWeeks: number | null; goalKg: number | null; weekBalance: number | null; unconfirmed: number;
    };
    export function formatStatus(s: StatusInput): string
    ```
    Pure. The parts are joined with ` · `. Weight `82.1`. `avg 82.4`. The rate is `↓0.6/wk` when < 0, `↑0.2/wk` when > 0, and `need 7 weigh-ins for a rate` when null. The ETA is `~11 wks to 76` (rounded up), `at goal` when 0, and `not losing` when there's a rate but no ETA. The week is `week +3` / `week -1` / `week 0`. Unconfirmed reads `1 day to confirm` / `2 days to confirm` and is omitted when 0. Parts with null inputs are omitted. With no weight at all, it starts with `no weigh-ins yet`.
  - `db.ts`: `OWNER_ID: string` (from env `OWNER_ID`) and `db(): SupabaseClient` (service role, from env `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, via `npm:@supabase/supabase-js@2`).
  - `queries.ts`: `getStatusInput(): Promise<StatusInput>` (reads `nutrition.progress` and the current-week `nutrition.week_balance`, filtered by `OWNER_ID`), `getWidgetPayload(): Promise<WidgetPayload>` where `WidgetPayload = StatusInput & { proteinG: number; proteinTarget: number | null; spaceLeft: number | null; topWarning: string | null; warnings: string[] }`. The top warning is the lowest `priority`.

- [ ] **Step 1: Write the failing tests:**
  - `status.test.ts`: the full example (fields in `StatusInput` order) `{82.1, 82.4, -0.6, 10.2, 76, 3, 1}` → `"82.1 · avg 82.4 · ↓0.6/wk · ~11 wks to 76 · week +3 · 1 day to confirm"`. All nulls with 0 unconfirmed → `"no weigh-ins yet"` **(Review Focus 3)**. A rate of `0.1` with a null ETA → contains `"↑0.1/wk · not losing"`. 2 unconfirmed → ends with `"2 days to confirm"`. ETA 0 → contains `"at goal"`.
  - `validate.test.ts`: `"82,1"` → 82.1. `821` and `8.21` → `ok:false`, with the error containing `"between 30 and 250"` **(Review Focus 2)**. `"abc"` → `ok:false`.
  - `auth.test.ts`: equal → true. Different → false. `null`/`""` given, or expected undefined → false.
- [ ] **Step 2: Run them to make sure they fail.** `npx vitest run tests/unit`. Expected: FAIL (cannot resolve module).
- [ ] **Step 3: Implement** the five modules.
- [ ] **Step 4: Run them to make sure they pass.** `npx vitest run tests/unit`. Expected: all pass.
- [ ] **Step 5: Commit.** `git commit -m "feat(functions): shared auth, validation, status formatting, queries"`

### Task 6: `weigh` and `widget` endpoints

**Files:**
- Create: `supabase/functions/weigh/index.ts`, `supabase/functions/widget/index.ts`, `supabase/functions/.env.local.example`
- Test: `tests/integration/endpoints.test.ts`

**Interfaces:**
- Consumes: Task 5 modules and the seed owner.
- Produces:
  - `POST /functions/v1/weigh`, header `x-hub-token: <WEIGH_TOKEN>`, body JSON `{"weight": "82,1"}`. Returns `200 text/plain` with the `formatStatus` line after inserting `source='shortcut'`. `400 text/plain` with the `parseWeight` error. `401` with an empty body for a bad token. Nothing else is writable with this token.
  - `GET /functions/v1/widget`, header `x-hub-token: <WIDGET_TOKEN>`. Returns `200 application/json` `WidgetPayload`, or `401`. Read-only.
  - Env: `OWNER_ID`, `WEIGH_TOKEN`, `WIDGET_TOKEN`, `CONNECTOR_SECRET` (the last is used in Task 7).

- [ ] **Step 1: Write the failing test** `endpoints.test.ts`. It reads `BASE=http://127.0.0.1:54321/functions/v1` and tokens from `supabase/functions/.env.local`:
  - weigh with a good token and `"82,1"` → 200, and the body starts with `"82.1 · avg "`.
  - weigh with `821` → 400, and the body contains `"between 30 and 250"`. Then a widget call shows `latestWeight` ≠ 821. **(Review Focus 2)**
  - weigh with the widget token → 401. Widget with the weigh token → 401.
  - widget with a good token → 200 JSON with the keys `currentAvg, rateKgWk, etaWeeks, weekBalance, proteinG, topWarning, warnings`.
- [ ] **Step 2: Run it to make sure it fails.** In a second terminal, `npx supabase functions serve --env-file supabase/functions/.env.local`. Then `npx vitest run tests/integration/endpoints.test.ts`. Expected: FAIL (404).
- [ ] **Step 3: Implement both functions** (`Deno.serve`). Check the token first with `tokenMatches`.
- [ ] **Step 4: Run it to make sure it passes.** `npx supabase db reset` (fresh seed), then rerun. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat(functions): weigh and widget endpoints"`

### Task 7: MCP connector

**Files:**
- Create: `supabase/functions/mcp/index.ts`, `supabase/functions/mcp/tools.ts`
- Test: `tests/integration/mcp.test.ts`

**Interfaces:**
- Consumes: Task 5 modules and the views from Tasks 2–3.
- Produces:
  - The endpoint `POST /functions/v1/mcp/<CONNECTOR_SECRET>`: stateless Streamable HTTP (new server and transport per request, `sessionIdGenerator: undefined`, JSON responses enabled), built on the web-standard Streamable HTTP transport from `npm:@modelcontextprotocol/sdk`. A wrong or missing secret in the path → `404` with an empty body. This is authless remote MCP, which Claude Pro custom connectors support.
  - Tools (zod input schemas). Every write handler returns `formatStatus(await getStatusInput())` appended after a one-line confirmation:
    - `log_weight({ weight_kg: number, measured_at?: string })`: `parseWeight`, `source='chat'`.
    - `log_food({ items: Array<{ product: string, servings?: number } | { description: string, kcal_low: number, kcal_high: number, protein_g: number }>, eaten_on?: string })`. `eaten_on` defaults to `core.local_today(OWNER_ID)` (via rpc), never the UTC date **(Review Focus 1)**. Product names match `name` or `aliases` case-insensitively among active products. An unknown product → an error listing the active product names, and nothing from that call is stored.
    - `update_food_entry({ id: number, description?, kcal_low?, kcal_high?, protein_g?, eaten_on? })` and `delete_food_entry({ id: number })`
    - `tag_day({ day: string /* YYYY-MM-DD */, status: 'deficit'|'even'|'surplus', note?: string })`: upsert on `(user_id, day)` **(Review Focus 4)**
    - `manage_product({ action: 'list'|'add'|'update'|'deactivate', name?, aliases?, kcal_per_serving?, protein_g_per_serving? })`
    - `set_target({ key: 'goal_weight_kg'|'target_rate_kg_per_week'|'kcal_budget_daily'|'protein_g_daily', value: number, valid_from?: string })`: upsert on `(user_id,key,valid_from)`. `valid_from` defaults to local today.
    - `set_setting({ key: 'timezone'|'week_starts_on'|'cut_start_date', value: string })`. Validates the IANA zone with `Intl.DateTimeFormat`, `0–6`, or an ISO date.
    - `get_today()`, `get_progress()`, `get_week({ week_start?: string })`: return the view rows as JSON text, plus today's food entries with their ids for `get_today`.
  - The tool descriptions carry the user's shorthand. Use the log lines from the spec's Brief §2 as examples verbatim. `log_food`'s description says: *estimate base-meal food from the user's words as a kcal range (low–high) and protein. Use a product when the words match a known product. Today's last meal is usually not logged, and that's expected.* `tag_day` says: *resolve "yesterday"/"tuesday" to a date in the user's timezone before calling.*

- [ ] **Step 1: Write the failing test** `mcp.test.ts`. It uses the SDK `Client` + `StreamableHTTPClientTransport` against `${BASE}/mcp/${CONNECTOR_SECRET}`:
  - `listTools` returns exactly the 11 tool names above.
  - `log_food` with `[{product:'bar', servings:2}, {description:'schnitzel, rice, salad', kcal_low:700, kcal_high:950, protein_g:45}]` → the text contains `"·"` (status line). Then `get_today` shows `kcal_low` increased by 1100 and `kcal_high` increased by 1350 compared with before.
  - `log_food` with `[{product:'pizza'}]` → `isError` true, the text lists `shake`, and `get_today` is unchanged.
  - `tag_day` twice on the same day (`deficit`, then `surplus`) → `get_week` shows that day as `surplus` with no error. **(Review Focus 4)**
  - `log_weight` with `821` → `isError` true. **(Review Focus 2)**
  - `log_food` with no `eaten_on`, after `set_setting timezone='Pacific/Kiritimati'` → the stored `eaten_on` equals `(now() at time zone 'Pacific/Kiritimati')::date` (checked via `get_today().day`). **(Review Focus 1)**
  - A wrong secret in the path → HTTP 404.
- [ ] **Step 2: Run it to make sure it fails.** With functions being served: `npx vitest run tests/integration/mcp.test.ts`. Expected: FAIL (404 for every call).
- [ ] **Step 3: Implement** `index.ts` (path secret check + transport) and `tools.ts` (registration + handlers).
- [ ] **Step 4: Run it to make sure it passes.** `npx supabase db reset`, then rerun. Expected: PASS. Also `npx @modelcontextprotocol/inspector`, pointed at the local URL, lists the tools.
- [ ] **Step 5: Commit.** `git commit -m "feat(functions): MCP connector with nutrition tools"`

### Task 8: Web app shell, login and UI kit

**Files:**
- Create: `web/` via `npm create vite@latest web -- --template react-ts`, then `web/src/lib/supabase.ts`, `web/src/ui/{Card.tsx,Stat.tsx,Badge.tsx,Button.tsx,index.ts}`, `web/src/app/{App.tsx,Login.tsx,Shell.tsx}`, `web/.env.example`, `web/public/` icons
- Test: `web/src/app/App.test.tsx`

**Interfaces:**
- Produces:
  - `supabase` client from `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
  - UI kit: `Card({title?, children})`, `Stat({label, value, sub?, tone?: 'ok'|'warn'|'muted'})`, `Badge({tone, children})`, `Button`. Tailwind dark palette, mobile-first.
  - `Shell` with bottom tabs `Today | Progress | Edit`, routed with `react-router-dom` at `/`, `/progress`, `/edit`. Module screens mount from `web/src/modules/nutrition/*`.
  - `Login`: email input → `supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: window.location.origin } })` → "check your email".
  - PWA: `vite-plugin-pwa` manifest (`name: "Hub"`, `display: "standalone"`, dark `theme_color`, 192/512 icons), so it installs on iPhone.

- [ ] **Step 1: Scaffold.** Vite react-ts, then `npm i @supabase/supabase-js react-router-dom recharts` and `npm i -D tailwindcss @tailwindcss/vite vite-plugin-pwa vitest @testing-library/react @testing-library/jest-dom jsdom`.
- [ ] **Step 2: Write the failing test** `App.test.tsx`, with `supabase.auth.getSession` mocked: no session → renders the email field and the "Send magic link" button. With a session → renders the tabs `Today`, `Progress`, `Edit`.
- [ ] **Step 3: Run it to make sure it fails.** `npm -w web exec vitest run`. Expected: FAIL.
- [ ] **Step 4: Implement** the shell, login, UI kit and PWA config.
- [ ] **Step 5: Verify.** `npm -w web exec vitest run` passes. `npm -w web run build` succeeds and `web/dist/manifest.webmanifest` exists.
- [ ] **Step 6: Commit.** `git commit -m "feat(web): app shell, magic-link login, UI kit, PWA"`

### Task 9: Today and Progress screens

**Files:**
- Create: `web/src/modules/nutrition/{queries.ts,Today.tsx,Progress.tsx}`, `web/src/lib/format.ts`
- Test: `web/src/modules/nutrition/Today.test.tsx`, `web/src/modules/nutrition/Progress.test.tsx`

**Interfaces:**
- Consumes: the views (`nutrition.today`, `nutrition.week_balance`, `nutrition.daily_summary`, `nutrition.progress`, `nutrition.weight_daily`, `nutrition.pace_line`, `nutrition.warnings`). The UI kit.
- Produces: `queries.ts` hooks `useToday()`, `useWeek()` (current-week `daily_summary` rows + the `week_balance` row), `useProgress()`, `useWeightSeries()`, `usePaceLine()` and `useWarnings()`. Each returns `{ data, loading, error }` via supabase-js `.schema('nutrition').from(view)`. RLS scopes the rows, so there's no user filter.

- [ ] **Step 1: Write the failing tests** (mock `queries.ts`):
  - `Today`: with `today={budget:2000,kcal_low:900,kcal_mid:1000,kcal_high:1100,space_left:1000,space_left_low:900,space_left_high:1100,protein_g:96,protein_target:150}` → shows `1000` with `900–1100`, and `96 / 150 g`. The week strip renders 7 cells. A confirmed deficit day shows `deficit` without `~`, and an unconfirmed surplus day shows `~ surplus`. All warnings render as text.
  - `Progress`: with `progress` all null and an empty series → shows `no weigh-ins yet` and doesn't throw **(Review Focus 3)**. With `rate_kg_wk:-0.6, eta_weeks:10.2, goal_kg:76, current_avg:82.4` → shows `↓0.6/wk` and `~11 wks to 76`. With a rate but no ETA → shows `not losing`.
- [ ] **Step 2: Run them to make sure they fail.** `npm -w web exec vitest run src/modules/nutrition`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - **Today:** a big "space left" stat with its range, protein, the week strip (7 days from `week_start`, each cell showing the day initial and status, with `~` for provisional ones), the week balance with the unconfirmed count, and the warnings list, most important first.
  - **Progress:** current avg, rate and ETA stats. Then a Recharts `ComposedChart` with daily weight as dots, `avg_7d` as a line, `pace_line` as a dashed line and the goal as a reference line. Then the budget hint, if there is one. Rate/ETA wording lives in `format.ts`, using the same wording rules as `status.ts`.
- [ ] **Step 4: Run them to make sure they pass, and check visually.** The tests pass. Then `npx supabase start` with the seed, `npm -w web run dev`, log in as the seed owner through the local Inbucket at `http://127.0.0.1:54324`, and check that both screens look right at 390 px wide.
- [ ] **Step 5: Commit.** `git commit -m "feat(nutrition): Today and Progress screens"`

### Task 10: Edit screen (corrective)

**Files:**
- Create: `web/src/modules/nutrition/Edit.tsx`
- Test: `web/src/modules/nutrition/Edit.test.tsx`

**Interfaces:**
- Consumes: the tables `nutrition.food_entries`, `nutrition.day_tags`, `nutrition.products`, `nutrition.weigh_ins` and `core.targets`/`core.settings` via supabase-js (RLS, no `user_id` sent).
- Produces: four sections. **Days:** the last 14 days from `daily_summary`, with a tap to set or clear the tag (upsert/delete on `day_tags`). **Food:** recent entries with editable description/kcal/protein and delete. **Products:** add, edit and deactivate. **Targets & settings:** the current value of each key, where saving inserts a new `core.targets` row valid from local today (or upserts the setting).

- [ ] **Step 1: Write the failing test** (mock the supabase client): setting a tag calls `upsert` on `day_tags` with `{day, status}` and `onConflict: 'user_id,day'`, and no `user_id` key in the payload. Saving the budget calls `insert` on `core.targets` with `{key:'kcal_budget_daily', value:1900, valid_from:<local today>}`.
- [ ] **Step 2: Run it to make sure it fails.** `npm -w web exec vitest run src/modules/nutrition/Edit.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement** `Edit.tsx`. Local today comes from `supabase.schema('core').rpc('local_today', { p_user: session.user.id })`, not the browser clock.
- [ ] **Step 4: Run it to make sure it passes.** Then do a manual check against the seeded local stack: re-tag a day, and `Today` reflects it after a refresh.
- [ ] **Step 5: Commit.** `git commit -m "feat(nutrition): corrective Edit screen"`

### Task 11: Scriptable widget and weight Shortcut

**Files:**
- Create: `widget/hub-widget.js`
- Modify: `docs/modules/nutrition.md` (add a section "Widget & Shortcut setup")

**Interfaces:**
- Consumes: `GET widget` and `POST weigh` from Task 6.

- [ ] **Step 1: Write `hub-widget.js`.** Constants `URL` and `TOKEN` sit at the top (the user pastes them in). It fetches the `WidgetPayload` and renders a small/medium widget: line 1 `"{currentAvg} {rate} · {eta}"`, line 2 `"Week balance {±n} · P {proteinG}/{proteinTarget}g"`, and line 3 `"⚠ {topWarning}"` only when it isn't null. On a fetch failure it shows `"hub unreachable"` with the time of the last try. Use the same rate/ETA wording as `status.ts`. Refresh after ~30 min (`widget.refreshAfterDate`).
- [ ] **Step 2: Write the setup doc section:**
  - Install the widget in Scriptable.
  - Build the Shortcut: Ask for Number → Get Contents of URL (POST, JSON `{"weight": <number>}`, header `x-hub-token`) → Show Result.
  - Point the existing Apple automation/widget at this Shortcut instead of Health. Optional: also "Log Health Sample" so Apple Health still receives the weight.
- [ ] **Step 3: Verify locally.** Run `curl` against both local endpoints with the seed data and check the JSON fills all three lines. Note in the doc that the real on-device check happens in Task 12.
- [ ] **Step 4: Commit.** `git commit -m "feat(widget): Scriptable widget and Shortcut setup"`

### Task 12: Deploy and verify (needs the user for account steps)

**Files:**
- Modify: `docs/modules/nutrition.md` (a "Deploy" section with the exact commands that were run, plus "What wasn't tested")

**Interfaces:**
- Consumes: everything.

Steps marked **(user)** need the user's browser, phone or accounts. Ask them, and wait for them before going on.

- [ ] **Step 1 (user):** Create a Supabase account and a free project in the region closest to the user. They give us the project ref. Then `npx supabase login` and `npx supabase link --project-ref <ref>`.
- [ ] **Step 2:** `npx supabase db push`. Expected: 4 migrations applied. The seed is **not** pushed.
- [ ] **Step 3 (user):** In Auth settings, set the Site URL to `https://hub.amiraharon.com`. The user signs in once by magic link (after Step 6), which creates their user. Read their id from `auth.users` to use as the production `OWNER_ID`.
- [ ] **Step 4:** Generate the three tokens (`openssl rand -hex 32`). Then `npx supabase secrets set OWNER_ID=… WEIGH_TOKEN=… WIDGET_TOKEN=… CONNECTOR_SECRET=…` and `npx supabase functions deploy mcp weigh widget --no-verify-jwt`.
- [ ] **Step 5 (user):** Create a Cloudflare account. Then `npx wrangler login`, `npm -w web run build` (with production `VITE_` env) and `npx wrangler pages deploy web/dist --project-name hub`.
- [ ] **Step 6 (user):** Attach the custom domain `hub.amiraharon.com` in Pages, then add a CNAME `hub` → `<project>.pages.dev` wherever `amiraharon.com`'s DNS lives (find out where with `dig NS amiraharon.com`).
- [ ] **Step 7 (user):** First-run setup by chat. Add the connector in the Claude app (Settings → Connectors → custom, URL `https://<ref>.supabase.co/functions/v1/mcp/<CONNECTOR_SECRET>`). Then by chat: set the timezone, week start, cut_start_date, the four targets and the real products (shake, bars).
- [ ] **Step 8: Verify** each item and write down what was actually observed:
  - `curl` weigh and widget with production tokens.
  - A chat `82.1` on iPhone returns the status line.
  - The Shortcut shows the reply.
  - The widget renders on the home screen.
  - `hub.amiraharon.com` installs to the home screen and loads Today in under 5 s.
- [ ] **Step 9:** Write the Deploy and "What wasn't tested" sections, then commit: `git commit -m "docs(nutrition): deploy commands and verification notes"`.
