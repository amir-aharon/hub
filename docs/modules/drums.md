# Drums (v1: the practice system)

Status: v1 live since 2026-12-12. **Redesign** (Apple-style screens, no minutes) built on branch `drums-redesign` on 2026-12-15, not deployed yet: see [the redesign spec](../superpowers/specs/2026-12-14-drums-redesign-design.md).

This module replaces the earlier song → gaps → sessions proposal in [modules.md](../modules.md#drums). The system is my own idea, checked against research in [research/2026-12-11-drums-practice-system.md](../research/2026-12-11-drums-practice-system.md).

Drums is built **on the shared core that the nutrition module creates** (Supabase project, web app shell with login, UI kit, widget plumbing). Nutrition v1 is merged to `main`, so drums can start on top of it.

Marks used below: **(decided)** means I said it. **(call)** means Claude proposed it and I didn't object; it can change without asking me. Anything else in the Build section is left to the builder.

---

## Brief

### 1. The question

**Am I working on the right few skills, and am I actually showing up for each of them?** It should also show me where my skills are leading: which songs I can already play along to, and which ones are blocked on what.

Why: drumming has endless dimensions to improve. Instead of mapping all of them, I work on a few skills at a time, practise them often, and move on when they're good enough. Tracking has to support that rhythm without turning into a number-chasing game. Chasing a number (BPM creeping 140 → 142 → 144) causes inaccuracy at best and injury at worst. **(decided)**

### 2. How I log

**In the site only, by tapping. No chat logging in v1. (decided)** Unlike nutrition, which gets logged throughout the day, drums happens in sessions, so a deterministic form right after playing is the right fit. This is a deliberate exception to the hub's chat-first principle ([core.md](../core.md)). The connector is parked for a later version.

**v1.1: chat tools added (decided, 2026-12-14).** Logging from the phone right after practice, and sending a skill planned with Claude into the pool. See [Chat connector (v1.1)](#chat-connector-v11). The site stays the place for the review, marking done, songs and passing on.

Typical logs, as taps on Home:

- Triplet coordination → step 3 → 20 min → "solid by the end"
- Singles → step 1 → 15 min → "weak day" (going back a step is a normal log)
- Yesterday: half-time shuffle → step 2 → 10 min
- Exploring technique (a skill was finished): RLRK fills → 10 min → "sloppy but fun"
- Adding a skill to the pool, adding a song, marking a skill done, the monthly review

### 3. What I look at

**Widget (Scriptable, iPhone home screen):** three hit/miss rows, one per category, last 21 days. In the last week of the month (and after, until the review is done) a review line appears. **(decided, review line is a call)**

```text
Tech   ■■□■■■□□■■■□■■□■■■□■■
Coord  ■□□■□■□□□■□□■□□■□■□□■
Time   □□■□□□■□□□■□□□□■□□■□□
                 review weekend: Dec 26–27
```

**Web app: four tabs, named Home · Skills · Songs · Year. (decided)** Mockups: the companion screens in `.superpowers/brainstorm/` (`logging.html`, `app-structure.html`, `review.html`).

- **Home:** the review banner (when due), the same three hit/miss rows as the widget, then the active skills grouped by category. Each skill card shows its month count, its last 3 sessions (date · step) and a **Log** button. A finished skill's card shows "exploring" and the sessions logged while exploring.
- **Skills:** the pool, filtered by state (backlog / done / passed on) and category. Each card gives a hint for picking: steps count, "unblocks Song C", "back from Oct (last at step 4)", "tried 1× while exploring". **+ Add skill.**
- **Songs:** ready and blocked songs, each with its required skills marked ✓ done, ◐ in progress, ○ backlog. **+ Add song.**
- **Year:** a GitHub-style grid of practice days, hit/miss only, plus one summary line per month: what got done, what was extended, what went back to the backlog. Tapping a day shows that day's sessions.

### 4. What it tells me unprompted

**No notifications of any kind. (decided)** The widget is the reminder: empty squares in a category are visible every time I look at my phone. The only text nudge is the review line on the widget and the review banner on Home.

### 5. Shape

Skill ladder (modules.md), plus a monthly cycle.

### 6. Not in this module (v1)

All **(decided)** unless marked:

- Chat logging and the connector in v1. Added in v1.1, minimal (see below).
- Numbers on sessions: no BPM, no seconds held, no counts. Steps and a free-text note only.
- Shading by minutes anywhere. Every grid is hit or miss.
- Rating sessions as weak or strong days.
- Filming. A "cover" means being able to play along. Nothing about filming appears in the system.
- Cover projects (planning a 1:1 cover with its own bottlenecks and repeated work). Maybe one day.
- Jam covers, warm-ups, jamming and other general playing. Not logged.
- Maintenance practice or periodic checks for finished skills.
- Vocabulary (fills, grooves and phrases from songs) as its own thing. A song's bottleneck that is a specific fill becomes an ordinary skill.
- Push notifications.
- Practice-health advice from the research (rotating skills within a sitting, about an hour of focused work a day at most, ramping load gradually, earplugs). That's how I practise, not something the app tracks. **(call)**

---

## The practice system

### Skills and categories

- I don't map every sub-skill of drumming. I fill a **pool** with skills I want, and add more as they come up. **(decided)**
Each skill belongs to **one category**, chosen by what the hard part is: **(decided)**

| Category | The hard part is… | Examples |
|---|---|---|
| **Technique** | One limb, or the hands as a pair, doing the motion alone | Singles at 180 bpm 16ths, doubles, accents and ghost notes, kick heel-toe doubles |
| **Coordination** | Two or more limbs working together | RLK triplets, RLKK, RLRK, ostinatos, independence, hi-hat foot under a groove |
| **Time & feel** | Where the notes land | Steadiness, subdivisions, half-time shuffle, odd meters, playing behind the beat |

If the struggle is one motion, it's technique. If it's limbs agreeing, it's coordination. If it's placement, it's time & feel. Accents and ghost notes are part of technique: a speed skill isn't done without proper dynamics.

- A skill has a **name**, a **category**, and an **ordered list of steps**. The last step is the done condition. **(decided)** Steps can describe anything: a tempo ladder (140 → 155 → 170 → 180 with accents and ghosts), phases (snare triplets → accent on 1 → random accents → random singles/doubles → orchestrate on toms → add bass drum → add hi-hat), or durations (1 min → 2 min → 3 min held). A skill with no natural steps has one step.
- **Steps can be edited at any time**, including mid-skill: rename, reorder, insert (to split a step that turned out too big), and remove. **(decided: edit mid-skill; details are a call, see Data)**
- A backlog skill may have no steps yet. **It needs at least one step before it can be picked at the review. (call)**

### Skill states

```text
backlog ──picked at review──▶ in progress ──marked done (any day)──▶ done
   ▲                               │
   └─────── back to backlog ───────┘   (extend = stays in progress)

passed on: kept but hidden from the backlog; can be restored
```

- **Backlog:** in the pool, available to pick. **(decided)**
- **In progress:** one of this month's active skills. **(decided)**
- **Done:** good enough. **(decided)**
- **Passed on:** I've decided against it for now. Not deleted, hidden from the backlog. Set while browsing the pool, usually during the review. It can be moved back to the backlog. **(decided; restoring is a call)**

### What "done" means

- Done means **"good enough: my effort pays off more elsewhere now"**. Not reaching it isn't a failure. **(decided)**
- **I mark a skill done myself, on any day**, from its card or at the review. The app never marks it done on its own. Logging the last step is evidence, not a trigger. **(decided: any day; manual is a call)**

### Sessions

- A **session** is one skill worked on in one sitting: **date, skill, step, optional note.** Two skills in one sitting are two sessions. There's no "sitting" layer. **(decided)**
- **No duration: drums does not track time (decided 2026-12-14, the redesign).** **Step is required for in-progress skills and optional when exploring. (call)**
- **There is no stored "current step". (decided)** A skill's progress is read from its last 3 sessions. Going back to an earlier step on a weak day is a normal entry.
- The date defaults to today, with "yesterday" and a date picker. **(call)**
- Sessions can be edited and deleted (corrective, occasional). **(call)**

### Exploring

- An unfinished in-progress skill **locks its category**: sessions in that category go to that skill. **(decided)**
- When all of this month's skills in a category are done, that category is **exploring** until the next review. I log sessions in it on any skill of that category from the pool (backlog or done). If what I'm trying isn't in the pool yet, I add it to the backlog right there. **(decided)**
- If a category has two active skills and only one is done, the category stays locked to the unfinished one. **(call)**

### The monthly cycle and review

- Skills are worked in **monthly cycles**, all together. There is no per-skill time limit. **(decided)**
- **3–4 skills are in progress in a cycle, with at least one per category. (decided)** The rule is enforced at the review: the new month can't start until it's met. **(call)**
- **The review happens on a weekend near the end of the month**, opened from a banner on Home. **(decided)** The banner (and the widget's review line) appears in the last 7 days of the open cycle's month and stays until the review is done. **(call)**
- **Step 1 – what happened:** for each skill of the cycle that isn't done yet, I choose **done**, **extend** (stays in progress next month) or **back to backlog**. Skills already marked done during the month are shown with what was explored after them. **(decided)**
- **Step 2 – pick:** extended skills carry over. The pool is shown grouped by category, marking which categories "need one". Each card shows its picking hints. I can move backlog skills to passed on here. **Start January** (or whichever month) is disabled until the rule is met. **(decided; layout is a call)**
- **Extending has no limit.** The card shows "month N" so a long-running skill is visible. **(call)**
- **The new cycle starts when I press Start**, not automatically on the 1st. If the review slips, the old skills stay active until then. **(call)**
- **One cycle per month.** A cycle is labelled with the calendar month it's for. The review can only be done once it's due: from the last 7 days of the open cycle's month onward. The new cycle is labelled with the month after the closed one, so a late review (say Jan 3 for December) still opens January, and a month is never skipped or doubled. **(call)**
- Marking a skill done stays possible any day; only the review itself waits until it's due. **(call)**
- **First use:** the first cycle starts through step 2 alone (pick 3–4 from the pool). **(call)**

### Songs

- A **song** has a title, an artist, and links to the skills it needs from the pool. **(decided)**
- Its status is **derived only**: **ready** when every linked skill is done, otherwise **blocked**, showing each skill's state. Nothing about a song is marked by hand. **(decided)**
- A song with no linked skills shows as ready. **(call)**
- A skill that unblocks songs shows "unblocks …" in the pool and at the review, as a reason to pick it. **(call)**

---

## Build

### Approaches considered

- **A. Build on the nutrition core once it's merged (picked).** Drums is one more module in the same site and Supabase project: a `drums` schema, a `web/src/modules/drums` folder, and a widget endpoint. It reuses login, the UI kit and deployment. Cost: it had to wait for nutrition v1 to be merged (done).
- **B. Start now on a branch off the nutrition branch.** Sooner, but nutrition is still changing, so drums would keep rebasing and both efforts would touch the same shared files. Not picked.
- **C. A separate app for drums.** Breaks "one site for every module" and duplicates login, hosting and the widget. Rejected.

### Stack

As built by nutrition v1: Supabase (Postgres, Auth, Edge Functions), Vite + React + TypeScript + Tailwind with the shared UI kit in `web/src/ui`, React Router, Cloudflare Pages at `hub.amiraharon.com`, Scriptable widget. No new infrastructure.

### Navigation across modules **(decided)**

The site has one tab bar today, holding nutrition's three tabs. With drums added:

- A small **module switcher in the header** ("Nutrition | Drums"). Each module keeps its own bottom tab bar.
- Routes are prefixed per module: nutrition moves to `/nutrition/…` (today, progress, edit), drums lives at `/drums/…` (home, skills, songs, year). Old nutrition URLs redirect to their new place.
- `/` opens **the module I used last** (remembered on the device), defaulting to nutrition.
- This changes shared code (`web/src/app/Shell.tsx`, routing, and nutrition's app test), so it's the first task of the drums build. A cross-module "today" screen stays an open question in [core.md](../core.md).

### Data (schema `drums`)

Record what happened, never derived numbers. Every table has `user_id default auth.uid()` and the "own rows" policy, as in `core`. All dates are local dates in `core.settings.timezone` (use `core.local_today`).

- `drums.skills`: name, category (`technique` | `coordination` | `time_feel`), state (`backlog` | `in_progress` | `done` | `passed_on`), done_on (date, nullable), created_at.
- `drums.skill_steps`: skill_id, position, title. **(call)** Sessions reference a step by its id, not by its number, so renumbering, inserting and reordering never rewrite history. A step that has sessions can be renamed or moved but not deleted (the UI says why).
- `drums.sessions`: played_on (date), skill_id, step_id (nullable), note (text, nullable), created_at.
- `drums.cycles`: label_month (date, first of month), started_on, reviewed_on (nullable). At most one open cycle (`reviewed_on is null`).
- `drums.cycle_skills`: cycle_id, skill_id, outcome (`done` | `extended` | `backlog`, nullable until the review). A skill marked done mid-month gets outcome `done` at that moment.
- `drums.songs`: title, artist.
- `drums.song_skills`: song_id, skill_id.

`skills.state` is stored (it's a decision I make), not derived. "Month N" for a skill is the number of consecutive cycles it appears in, derived.

### Views (`security_invoker`)

The web app and widget read these. Nothing recomputes them on the client.

- `drums.active_skills`: per skill of the open cycle: name, category, state, month N, last 3 sessions (date, step position, step title), exploring flag for its category.
- `drums.category_days`: per local date and category: hit (bool). Feeds the widget rows, the Home rows and the Year grid.
- `drums.review_due`: whether the banner shows, and the weekend dates to display.
- `drums.pool`: per skill: state, category, step count, last logged step, sessions logged while exploring, songs it unblocks, the month it last left a cycle.
- `drums.song_status`: per song: ready/blocked and each linked skill's state.
- `drums.cycle_summary`: per cycle: label, done / extended / back-to-backlog skills. For Year.

### Writes

The web app writes through the Supabase client under my session, with the rules enforced in the database, not only in the UI. **(call)**

- Logging is only possible on a skill that was in progress **on the session's date** (step required, must belong to that skill), or on any other skill of a category that was exploring **on that date** (step optional). The check uses the cycle that covered the date (`started_on` ≤ date, and before `reviewed_on` or still open), not today's state, and it runs on edits too. So logging Saturday's session after a Sunday review, or fixing an old session, keeps working. **(call)**
- Whether a past session was "exploring" is worked out the same way, from the cycle that covered its date. The pool's "tried N× while exploring" counts those sessions. **(call)**
- Starting a cycle (the review's last action) runs as one database function that records the outcomes, updates the states, opens the new cycle, and rejects anything that breaks the 3–4 / one-per-category rule.

### Widget

A separate Scriptable script, `widget/drums-widget.js`, alongside the nutrition one, served by a read-only endpoint that returns the three rows (21 hit/miss days each) and the review line. **(call)** Whether that is a new Edge Function or a parameter on the existing `widget` function is left to the builder. It uses the same read-only widget token.

### Seed

About 3 months of realistic data: a pool of ~12 skills across the three categories (some without steps, one passed on), two closed cycles with mixed outcomes, an open cycle with one category exploring, sessions with regressions and gaps, and 4 songs (one ready, three blocked in different ways). So Home, Skills, Songs, Year, the review and the widget can all be judged before real data exists.

### Left to the builder

The exact components and styling within the UI kit, how the Home log sheet is built, the date picker, the Year grid implementation (no charting library needed), the shape of the widget endpoint, test layout, and the deploy commands (add them to this doc under "Running it", as nutrition does).

---

## Definition of done (v1)

Adapted from [working-on-a-module.md](../working-on-a-module.md), since logging here is in the site, not by chat:

- Logging a session takes about 3 taps plus an optional note, from Home.
- I can see whether I showed up for each category this month in under five seconds (widget).
- After two weeks of real use, it has changed at least one decision, e.g. picking up a category whose row was empty, or picking a skill because it unblocks a song. If not, fix it or drop it.

---

## Chat connector (v1.1)

Status: live since 2026-12-14 (code in `supabase/functions/mcp/drums.ts`), tests included. Last updated: 2026-12-14.

### Why

Two uses **(decided)**:

1. **Logging from the phone right after practice**, in one chat line. Keep it minimal.
2. **Planning a skill with Claude**, then submitting it to the site's skill pool.

### Approaches

- **Add drums tools to the existing hub connector (picked).** Already installed in the Claude app with its secret; drums tools appear next to the nutrition ones.
- A separate drums connector: a second thing to install, no benefit. Rejected.
- Supabase's generic connector writing SQL: rejected for nutrition already (fragile, too broad).

### Tools **(decided)**

| Tool | For |
|---|---|
| `get_drums` | Active skills (ids, category, steps with ids and positions, last 3 sessions), exploring categories, the backlog/done skills of exploring categories, today's local date, review due date. Claude reads it to resolve names. |
| `log_session(skill, step?, date?, note?)` | "triplets step 3, solid by the end". |
| `update_session(id, …)` / `delete_session(id)` | Corrections. |
| `add_skill(name, category, steps[])` | A planned skill goes to the backlog. |
| `update_skill(skill, name?, category?, steps?)` | Edit name, category or steps, under the site's rules. |

- **Not in chat (call):** marking done, the monthly review, songs, passing on. These stay deliberate, in the site.
- **Rules:** enforced by the database exactly as for the site; a refusal returns the reason in plain words ("step required for an active skill"). **(decided)**
- **Every write replies with one status line (decided, like nutrition)**, e.g. *"Triplet coordination · step 3 · coord ✓ today · review opens Dec 25"*.
- **Shorthand in tool descriptions (decided):** real examples; Claude matches skill and step names loosely (by name, step number or step title) and asks when ambiguous. No numbers: no minutes (removed in the redesign), no BPM, no ratings.

### Calls for the builder

- **Skill and step references:** tools accept a skill id or name, and a step position or title; the tool resolves them against the database and fails with the list of candidates when ambiguous or unknown. Nothing is created on the fly by `log_session` (a new skill is an explicit `add_skill`). **(call)**
- **Acting as the owner:** the connector uses the service role with `OWNER_ID`, so `auth.uid()` is null. Session writes go straight to `drums.sessions` with `user_id = OWNER_ID` (the trigger enforces the rules). Saving a skill uses owner-parameterised versions of `save_skill`/`save_steps` that only `service_role` may execute; the site keeps calling the `auth.uid()` versions. **(call)**
- **`update_skill` steps:** the full ordered list of `{id?, title}`; ids come from `get_drums`. Steps omitted from the list are removed (refused if used). **(call)**
- **Dates:** `date` is YYYY-MM-DD; Claude resolves "yesterday" itself; default is the owner's local today. **(call)**
- **Tests last** (the user's standing preference): build, the user tries it from the Claude app, then tests.

---

## Running it

### Where things live

| What | Where |
|---|---|
| Web app | https://hub.amiraharon.com/drums (same site as nutrition; switch modules in the header) |
| Database | Supabase project `hub` (ref `pnsgmaraqepkoizpsaeg`), schema `drums` |
| Widget endpoint | `GET https://pnsgmaraqepkoizpsaeg.supabase.co/functions/v1/drums-widget`, header `x-hub-token: <WIDGET_TOKEN>` (same token as the nutrition widget) |
| Widget script | [widget/drums-widget.js](../../widget/drums-widget.js): paste URL and token, run as a **medium** Scriptable widget |
| Chat | The existing hub connector in the Claude app (`.../functions/v1/mcp/<CONNECTOR_SECRET>`): tools `get_drums`, `log_session`, `update_session`, `delete_session`, `add_skill`, `update_skill` ([supabase/functions/mcp/drums.ts](../../supabase/functions/mcp/drums.ts)) |

### Local development

As in [nutrition.md](nutrition.md#local-development). The seed (`supabase/seed_drums.sql`) adds ~3 months of drums data for `owner@example.local`. That account has no password locally; set one with the admin API or use the email link (mail at http://127.0.0.1:54324).

### Tests

```
npm run test:db            # pgTAP: drums rules and views (drums_rules, drums_views)
npm run test:web           # screens: Home, LogSheet, Skills, Review, module navigation
npm run test:integration   # includes drums-widget (needs functions:serve)
npm test                   # unit, includes the widget scripts' links
```

### Deploy (exact commands used on 2026-12-12)

```
npx supabase link --project-ref pnsgmaraqepkoizpsaeg
npx supabase db push --remote --yes                     # 5 drums migrations, never the seed
# API: exposed schemas = public,graphql_public,core,nutrition,drums
#   (Management API PATCH /v1/projects/pnsgmaraqepkoizpsaeg/postgrest, {"db_schema": "..."})
npx supabase functions deploy drums-widget --remote=pnsgmaraqepkoizpsaeg --no-verify-jwt --yes
npm --prefix web run build                              # uses web/.env.production (gitignored)
npx wrangler pages deploy web/dist --project-name amiraharon-hub --branch main
```

No new secrets: `drums-widget` uses the existing `WIDGET_TOKEN` and `OWNER_ID`.

Chat connector (v1.1):

```
npx supabase db push --remote --yes                     # migration 0011: owner-parameterised skill saves
npx supabase functions deploy mcp --remote=pnsgmaraqepkoizpsaeg --no-verify-jwt --yes
```

No new secrets either: the connector already has `CONNECTOR_SECRET` and `OWNER_ID`.

### Deploy (redesign, not run yet)

Back to back, in this order. Between steps 1 and 2 chat logging fails (the old function still sends minutes); the old site fails the same way until step 3.

```
npx supabase db push --remote --yes                     # migration 0013: drops drums.sessions.minutes (deletes stored durations for good)
npx supabase functions deploy mcp --remote=pnsgmaraqepkoizpsaeg --no-verify-jwt --yes
npm --prefix web run build
npx wrangler pages deploy web/dist --project-name amiraharon-hub --branch main
```

### What wasn't tested

- The drums screens on the real iPhone home-screen app (only tested locally in jsdom, and by the user in a desktop browser).
- The drums Scriptable widget on a real iPhone. The endpoint was checked live: 401 on a bad token, empty rows and "pick your first skills" with no data.
- The monthly review with real dates crossing a month end (tested with shifted dates in the database).
- The nutrition widget's new link (`/nutrition`) on the phone: the Scriptable script there must be updated by hand.

### Small known issues (deferred)

- Chat accepts a future date for a session.
- Chat refuses `step: "step 3"` (it wants `3` or words from the title). (Minutes are gone since the redesign; a stray minutes argument is ignored.)
- If building the reply line fails, chat reports an error although the session was saved; check before logging again.
- Skill names are unique only case-sensitively, so two skills can differ by capitals and then be ambiguous in chat.
- `add_skill` saves in two writes; if undoing a failed one also fails, a skill without steps is left behind.
- The database accepts a future-dated session; only the date picker prevents it.
- A late review still shows the past weekend's dates.
- Picking first skills in the last 7 days of a month makes the review due at once.
- Undoing "done" drops exploring sessions logged meanwhile from the explored lists.
- Saving a song's skills is two requests; a failure in between leaves the song with no skills.
