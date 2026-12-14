# Nutrition (v1: the cut)

Status: v1 live (2026-12-11), waiting for first-run setup. Last updated: 2026-12-11.

v1 is built around the current cut, but the module is meant to outlast it: later phases (maintenance, a bulk) extend it rather than replace it. Workouts (reps, mobility, running) belong to the separate Training module.

This is the first module, so building it also builds the shared core (connector, `core` schema, web app shell, UI kit). Everything about the core here follows [core.md](../core.md) except where this doc says otherwise.

Marks used below: **(decided)** means I said it. **(call)** means Claude proposed it and I didn't object; it can change without asking me. Everything else in the "Build" section is left to the builder.

---

## Brief

### 1. The question

**Is my cut on track, and if not, what's the one thing to change?** It should also tell me how much room I have left today and roughly how many weeks until I reach my goal weight.

Why: tracking today costs energy and gives nothing back. Weight goes into Apple Health and I never look at it. Calorie counting in MyFitnessPal is too much work, and military base food can't be logged there anyway. So the cut feels like a gamble. When I can see I'm on track, it gets easier to say no to treats. The module has to make tracking cheap and make it pay off right away.

### 2. Real log lines

- `82.1`: morning weight, sent from the existing iPhone widget (via a Shortcut) or typed in chat.
- `shake`: the breakfast protein drink. Its nutrition is exact.
- `2 bars`, `protein pudding`: protein products with exact, known nutrition.
- `lunch: schnitzel, rice, salad, a bit of hummus`: a base meal described in my own words. Claude estimates it.
- `how much room do I have left?`
- `yesterday was a deficit day` / `tuesday surplus`: tagging a day after the fact.
- `the schnitzel was a small one, lower it`: correcting an estimate.

### 3. What I look at

**Scriptable widget (iPhone home screen):**

```
82.4 ↓0.6/wk · 11 wks to 76
Week balance +2 · P 96/150g
⚠ no weigh-in for 3 days
```

**Web app, Today and Progress (iPhone home-screen app and laptop):**
- Space left today (budget minus estimated intake), protein so far against the target.
- Week strip: each day marked deficit / even / surplus, confirmed or provisional (`~`).
- Weight chart: daily weigh-ins, 7-day average, and the goal-pace line, with the ETA.
- The one thing to fix, when there is one (see Nudges).
- Occasional, corrective editing: fix a food entry, re-tag a day, edit products, edit targets.

### 4. What it tells me unprompted

**Nothing is pushed (decided).** Warnings appear on the widget and the dashboard only. They say what to do:

- No weigh-in for 3+ days: "no weigh-in for 3 days".
- Unconfirmed days this week: "2 days to confirm".
- Pace behind the target for 2+ weeks: "losing 0.3/wk vs 0.6 planned, budget probably ~300 too high" (see Budget check).

Claude also gives a short status after each log through the connector, e.g. after a weight: *"82.1 · avg 82.4 · ↓0.6/wk · ~11 wks to 76 · week +3 · 1 day to confirm"*. That gives logging an immediate payoff.

### 5. Shape

Numbers over time + targets (weight, intake), plus a weekly count (day balance).

### 6. Not in this module (v1)

- Counting calories precisely, a food database, MyFitnessPal. **(decided)**
- Planning meals ahead. Base meals can't be planned. **(decided)**
- Rating meals as light / normal / heavy. Rejected in favor of free-text descriptions. **(decided)**
- Push notifications of any kind. **(decided)**
- Reps during the cut, the ankle/wrist mobility quota, running. These belong to the Training module (workouts), built later. **(decided)**
- Importing past weights from Apple Health. **(call)**: start fresh, since the trend needs only about 2 weeks.

---

## How it works

### Food

- **Known products (decided):** the breakfast shake and protein products have exact nutrition. The hub keeps a short product list (name, aliases, kcal and protein per serving). Logging one is a word plus an optional count.
- **Base meals (decided):** I describe them in words, and Claude estimates **kcal as a range** (low–high) and protein. The description is stored next to the estimate so it can be corrected later.
- **Last meal of the day (decided):** usually eaten based on the space left and **not logged**. That's expected, not a failure.

### Days

Each day has a status: **deficit**, **even**, or **surplus**.

- **Provisional** (computed): from the logged intake against the daily budget. Midpoint of the estimate ≤ budget − 100 → `~deficit`. Within ±100 → `~even`. More than budget + 100 → `~surplus`. **(call)** It's optimistic by design, since the evening meal is usually missing.
- **Confirmed** (tagged by me, any time later): **always overrides** the provisional status. **(decided)**
- A day with nothing logged and no tag has no status and doesn't count toward the balance. **(call)**
- **Week balance** = deficit days − surplus days. It counts provisional days too, and the UI shows how many are unconfirmed. **(call)**
- "Even" exists so honest in-between days aren't forced into a side. **(call)**

### Weight

- **The hub is the place weight lives (decided)**, not Apple Health. The existing widget habit stays. The Shortcut sends the number to the hub and shows the hub's reply.
- 7-day average = mean of each day's weigh-ins over the last 7 calendar days that have one. If there are several on one day, use the first of that day. **(call)**
- **Observed rate** = slope of a least-squares line over the last 14 days of daily weights, in kg/week. Show it only with ≥ 7 weigh-ins in that window. **(call)**
- **ETA** = (current 7-day avg − goal) / observed rate, in weeks. If the rate isn't negative, show "not losing" instead of an ETA. **(call)**

### Budget check (the scale is the judge)

The estimates are rough, so the weight trend checks the budget. **(decided in principle; formula is a call)**

- Once there are ≥ 14 days of data, compare the observed rate with the target rate.
- Off pace is two-way. If the loss differs from the target by more than the tolerance (`pace_tolerance_kg_per_week`, default 0.25) for 2 consecutive weeks, the budget is off: `off_pace` = `slow` (losing less than planned) or `fast` (losing more).
- Size of the gap: |target rate − observed rate| × 7700 / 7 kcal per day, rounded to 50. Slow: "budget probably ~N too high" (`pace_behind`). Fast: "losing faster than planned, budget could be ~N higher" (`pace_ahead`).
- It's a hint only. The budget changes only when I change the target.

### Targets (in `core.targets`, versioned with `valid_from`)

`goal_weight_kg`, `target_rate_kg_per_week`, `kcal_budget_daily`, `protein_g_daily`, `pace_tolerance_kg_per_week` (optional, default 0.25). I set them by chat or in the web app. The values come from me at setup. The original prompt said protein 140 g. The mockups above use example numbers.

**(call)** Cut start: `cut_start_date`, stored in `core.settings` (it's a date, not a versioned number). The start weight is the 7-day average on that date. The goal-pace line runs from there at the target rate. If the rate changes later, the line bends at that date instead of restarting, so being behind pace can't disappear when a target changes.

**(call)** Settings in `core`: `timezone` (all "days" are local days in it) and `week_starts_on`. I set both at setup.

---

## Build

### Approaches considered

- **A. Everything at once: connector, database, web app and widget. (picked)** I want the full thing from the first build.
- **B. Connector and widget first, web app second.** Faster to start logging. Not picked.
- **C. No custom connector: Claude writes queries itself through Supabase's ready-made connector.** Fastest, but fragile and too broad in access. Rejected.

### Stack (from core.md, confirmed by this module)

- **Supabase:** Postgres, Auth, Edge Functions.
- **Connector:** a remote MCP server as a Supabase Edge Function, added to the Claude app as a custom connector. Narrow tools. The shorthand is explained in tool descriptions, using the log lines above.
- **Web:** Vite + React + TypeScript + Tailwind, an installable home-screen web app, dark theme, mobile-first, static deploy. Email magic-link login. One charting library across the site (builder picks).
- **Widget:** Scriptable.
- **Weight Shortcut:** an iOS Shortcut that sends the number and shows the reply text.

### Infrastructure

- **Accounts today (decided):** Claude Pro plan. The domain `amiraharon.com` is owned. No Supabase project and no hosting yet.
- **Supabase:** a new project on the free plan. **(call)** Free projects pause after about a week with no activity. Daily weigh-ins should keep it active. If it does pause, the widget and Shortcut stop working until it's resumed from the dashboard. Upgrading later doesn't change any URLs.
- **Site hosting:** Cloudflare Pages, free, serving the static build at `hub.amiraharon.com`. **(call)** The subdomain is set up with a CNAME wherever the domain's DNS lives today. The builder finds out where that is.
- **Stable addresses:** the connector, `weigh` and `widget` Edge Function URLs are on the Supabase project URL. These are what get saved into the Claude app, the Shortcut and the widget.

### Data (schema `nutrition`)

Record what happened, never derived numbers:

- `nutrition.products`: name, aliases (text[]), kcal_per_serving, protein_g_per_serving, active.
- `nutrition.food_entries`: eaten_on (local date), logged_at, description (my words), product_id (nullable), servings, kcal_low, kcal_high, protein_g, kind (`product` | `estimate` | `pending`). For products, low = high. `pending` is a meal logged but not yet estimated: kcal_low, kcal_high and protein_g are null (and only null for pending), so it isn't counted; the views expose `pending_count` ("Meals to estimate").
- `nutrition.weigh_ins`: measured_at (timestamptz), weight_kg, source (`shortcut` | `chat` | `web`).
- `nutrition.day_tags`: day (local date, unique per user), status (`deficit` | `even` | `surplus`), note.

Every table has `user_id default auth.uid()` and the "own rows" policy (core.md). The connector, Shortcut endpoint and widget endpoint run server-side with a fixed owner ID and must set `user_id` explicitly, because there's no `auth.uid()` there.

### KPIs (views, `security_invoker`)

- `nutrition.daily_summary`: per day: logged kcal low/mid/high, protein, provisional status, tag, final status, confirmed flag.
- `nutrition.today`: budget, logged mid, space left (and range), protein against the target.
- `nutrition.weight_trend`: per day: weight, 7-day average.
- `nutrition.progress`: current avg, observed rate, target rate, goal, ETA, budget-check hint.
- `nutrition.week_balance`: per week: deficit, even, surplus, unconfirmed counts, balance.
- `nutrition.warnings`: the active warnings (section 4), as rows of (module, priority, text). **(call)** It stays a module view for now, not a shared `core` nudge mechanism, but it uses columns a later `core` view can merge across modules. The dashboard shows all warnings. The widget shows the highest-priority one: pace behind > no weigh-in > unconfirmed days.

The web app, connector and widget all read these. Nothing recomputes KPIs.

### Connector tools (one job each)

- `log_weight(weight_kg, measured_at?)`
- `log_food(items[], eaten_on?)`: `eaten_on` defaults to today, so food can be logged after the fact. Each item is a product reference with servings, or a description with Claude's kcal_low/kcal_high/protein estimate. The tool description tells Claude to estimate base-meal food as a range and to use known products when the name matches.
- `update_food_entry`, `delete_food_entry`
- `tag_day(day, status, note?)`: accepts relative days ("yesterday", "tuesday") resolved by Claude to a date before calling.
- `manage_product` (add/update/deactivate)
- `set_target(key, value, valid_from?)`
- `get_today`, `get_progress`, `get_week`: return view rows. Every write returns the short status line from section 4.

### Auth

- **Web:** Supabase magic link (core.md).
- **Connector, Shortcut, widget:** single-user secrets mapped to the fixed owner ID (core.md). Use separate tokens so the widget's token is read-only and the Shortcut's can only log weight. **(call)**
- **Builder to verify:** how the Claude app's custom connectors authenticate (OAuth vs authless with a secret in the URL). Pick the simplest option that works in the Claude iPhone app, and keep it easy to move to OAuth later.

### Widget and Shortcut endpoints **(call, differs from core.md)**

core.md has the widget reading views directly over Supabase REST. Since the views use `security_invoker` with "own rows" policies, a token without a user session would see nothing. Instead, use small Edge Functions:

- `widget`: returns one JSON object (avg, rate, ETA, week balance, protein today, warnings) assembled from the views. Read-only token.
- `weigh`: accepts a weight, inserts it, returns the status line as plain text for the Shortcut to show. Write-weight-only token.

### Seed

Realistic sample data for about 4 weeks: products, mixed estimate and product entries, some tagged and some untagged days, gaps in weigh-ins. This is so the dashboard and warnings can be judged before real data exists.

### Left to the builder

Repo layout beyond `web/src/modules/nutrition`, the charting library, UI kit details, tool input validation details, Edge Function structure, deploy scripts (write the exact commands into this doc), how the Shortcut is distributed (an iCloud link or written steps).

---

## Definition of done (v1)

From [working-on-a-module.md](../working-on-a-module.md):

- Logging weight or food takes one chat sentence, and weight also works from the existing widget.
- I can see the cut's state on my phone in under five seconds (widget).
- After two weeks of real use, it has changed at least one decision, e.g. what I ate for dinner because of the space left. If not, fix it or drop it.

---

## Running it

### Where things live

| What | Where |
|---|---|
| Web app | https://hub.amiraharon.com (Cloudflare Pages project `amiraharon-hub`, also https://amiraharon-hub.pages.dev) |
| Database + functions | Supabase project `hub`, ref `pnsgmaraqepkoizpsaeg`, region eu-north-1, free plan |
| Connector | `https://pnsgmaraqepkoizpsaeg.supabase.co/functions/v1/mcp/<CONNECTOR_SECRET>` |
| Weight endpoint | `POST …/functions/v1/weigh`, header `x-hub-token: <WEIGH_TOKEN>`, body `{"weight": 82.1}` |
| Widget endpoint | `GET …/functions/v1/widget`, header `x-hub-token: <WIDGET_TOKEN>` |
| Secrets | `~/hub-secrets.env` on the laptop (never in git). Phone setup steps with the real values: `~/hub-setup.txt` |

Sign-ups are disabled: only the owner account exists. Supabase's built-in email sends only ~2 login emails per hour; if it says "rate limit exceeded", wait or ask Claude to generate a one-time login link with the admin API.

### Local development

```
npm install && npm --prefix web install
npx supabase start                 # local stack + seed (owner@example.local)
cp supabase/functions/.env.local.example supabase/functions/.env.local
npm run functions:serve            # in its own terminal
cp web/.env.example web/.env       # put the local anon key from `npx supabase status`
npm run web:dev                    # http://localhost:5173, login mail at http://127.0.0.1:54324
```

### Tests

```
npm run test:db            # pgTAP: views and KPI math (local stack)
npm test                   # unit: status line, validation, tokens
npm run test:integration   # connector + endpoints (needs functions:serve; run `npx supabase db reset` first)
npm run test:web           # web screens (mocked data)
```

### Deploy (exact commands used on 2026-12-11)

```
npx supabase login && npx wrangler login
npx supabase link --project-ref pnsgmaraqepkoizpsaeg
npx supabase db push --remote --yes                       # migrations only, never the seed
# API: exposed schemas = public,graphql_public,core,nutrition (Management API PATCH /v1/projects/<ref>/postgrest)
# Auth: site_url https://hub.amiraharon.com, redirect allow-list incl. pages.dev, disable_signup = true (PATCH /v1/projects/<ref>/config/auth)
npx supabase secrets set --remote=pnsgmaraqepkoizpsaeg --env-file ~/hub-secrets.env --yes
npx supabase functions deploy mcp weigh widget --remote=pnsgmaraqepkoizpsaeg --no-verify-jwt --yes
npm --prefix web run build                                # uses web/.env.production (gitignored)
npx wrangler pages deploy web/dist --project-name amiraharon-hub --branch main
# Domain: Pages custom domain hub.amiraharon.com + DNS CNAME hub -> amiraharon-hub.pages.dev (proxied)
```

Do **not** run `supabase config push`: the local config has localhost auth URLs and would overwrite production.

To redeploy after a change: `db push` (if migrations changed), `functions deploy` (if functions changed), build + `pages deploy` (if web changed).

### What wasn't tested

- The Claude app actually using the connector (only tested with an MCP client and raw JSON-RPC). Whether Claude estimates base meals well enough is the real test: watch it for the first week.
- The weight Shortcut and the Scriptable widget on a real iPhone.
- The web app installed to the iPhone home screen (PWA), and login on the phone.
- The budget hint and pace warning with real data (tested only with synthetic weigh-ins).
- Several days in a row around midnight in your real timezone.
