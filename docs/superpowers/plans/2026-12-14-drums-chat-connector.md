# Drums v1.1 Chat Connector Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add six drums tools to the existing hub MCP connector: read state, log/edit/delete sessions, add/edit skills.

**Architecture:** A new `supabase/functions/mcp/drums.ts` registers the tools next to the nutrition ones. Pure helpers live in `supabase/functions/_shared/drums.ts`: name matching and the status line. A migration adds owner-parameterised `save_skill_for`/`save_steps_for` that only `service_role` can execute, because the connector has no `auth.uid()`. Session writes go straight to `drums.sessions`, and the existing trigger enforces every rule.

**Tech Stack:** Supabase Edge Functions (Deno), `@modelcontextprotocol/sdk@1.32.2`, `zod@3.25.76`, Postgres.

**Spec:** [docs/modules/drums.md § Chat connector (v1.1)](../../modules/drums.md#chat-connector-v11)

**Order (the user's rule):** Phase 1 builds with **no tests**. Then **stop**: the user tries it from the Claude app against production (deploying the function and migration is part of that checkpoint, after they say go). Phase 2 is the tests, only when the user asks.

## Global Constraints

- Tool names, exactly: `get_drums`, `log_session`, `update_session`, `delete_session`, `add_skill`, `update_skill`.
- Not in chat: marking done, the review, songs, passing on.
- Sessions carry no numbers other than minutes. No BPM, no ratings.
- Every write replies with one status line. Example: `Triplet coordination · step 3 · 20 min · coord ✓ today · review opens Dec 25`.
- Every write sets `user_id = OWNER_ID`. Every read filters `.eq("user_id", OWNER_ID)`. This follows the existing connector.
- Database refusals reach the user in plain words. Strip the `drums: ` prefix and keep the rest.
- `log_session` never creates skills. Unknown or ambiguous references fail and list the candidates.
- Dates are `YYYY-MM-DD`. The default is `localToday()`, the owner's local day.
- New migrations only, numbered from `20261214000011_…`.

## Review Focus

1. **An ambiguous skill name.** For example, "co" matches "Triplet coordination" and "Coord linear". The tool fails, lists both, and logs nothing. (Task 5, unit test; Task 6, integration)
2. **Logging yesterday's session after a review** that sent the skill back to the backlog. It is accepted, exactly as in the site. (Task 6)
3. **`update_skill` that drops a step which has sessions.** The tool replies "Step has sessions; rename or move it instead", and the skill's name is unchanged. (Task 6)
4. **No date given near midnight.** The session lands on the owner's local day, not the UTC day. (Task 6)
5. **A signed-in site user calls `save_skill_for`** through the REST API, for any user. It is refused with "permission denied". (Task 4)

---

## Phase 1: Build (no tests)

### Task 1: Owner-parameterised skill saves

**Files:**
- Create: `supabase/migrations/20261214000011_drums_owner_saves.sql`

**Interfaces:**
- Produces:
  - `drums.save_steps_for(p_user uuid, p_skill bigint, p_steps jsonb) returns void`: the body of today's `save_steps`, with `auth.uid()` replaced by `p_user`.
  - `drums.save_skill_for(p_user uuid, p_skill bigint, p_name text, p_category text, p_steps jsonb) returns void`: the body of today's `save_skill`, calling `save_steps_for`.
  - `drums.save_steps(p_skill, p_steps)` and `drums.save_skill(…)` are redefined (`create or replace`) as one-line wrappers passing `auth.uid()`. Their signatures don't change, so the site keeps working.
  - Run `revoke execute on function drums.save_steps_for(uuid,bigint,jsonb), drums.save_skill_for(uuid,bigint,text,text,jsonb) from public, anon, authenticated`, then `grant execute … to service_role`.

- [ ] **Step 1:** Write the migration. Apply it with `npx supabase migration up --local`. Expected: "Migrations applied".
- [ ] **Step 2:** Commit: `git commit -m "Add owner-parameterised drums skill saves for the connector"`

### Task 2: Shared drums helpers

**Files:**
- Create: `supabase/functions/_shared/drums.ts`

**Interfaces:**
- Produces (pure; no database access):
  - `type Named = { id: number; name: string }`
  - `matchByName<T extends Named>(items: T[], ref: string | number): { ok: true; item: T } | { ok: false; error: string }`
    - A number matches by `id`.
    - A string tries these in order: a case-insensitive exact name; a numeric string as `id`; a unique case-insensitive substring of the name; then a unique match where every word of `ref` is a prefix of some word of the name.
    - With no match, it returns `no match for "<ref>". Options: a, b, c`.
    - With several matches, it returns `"<ref>" matches several: a, b. Which one?`
  - `type StepLite = { id: number; position: number; title: string }`
  - `matchStep(steps: StepLite[], ref: string | number): { ok: true; step: StepLite } | { ok: false; error: string }`
    - A number, or a numeric string, matches by `position`.
    - Anything else goes through `matchByName` over titles.
    - With no steps, it returns `this skill has no steps yet`.
  - `formatDrumsStatus(i: { skill: string; stepPosition: number | null; minutes: number; playedOn: string; today: string; hitsToday: ("technique"|"coordination"|"time_feel")[]; review: { due: boolean; dueOn: string } | null }): string`
    - The parts, joined with `" · "`:
      1. the skill name;
      2. `step N` or `no step`;
      3. `M min`;
      4. `for Dec 11` when `playedOn !== today`;
      5. when any category was hit today, the short names joined with a space, followed by `✓ today`. Short names are `tech`, `coord` and `time`, in category order.
      6. the review: `pick your first skills in the site` when `review` is null; `review is due` when it's due; otherwise `review opens Dec 25`.
    - Dates format as `Mon D` with English month abbreviations.
  - `friendlyDb(msg: string): string`: strips a leading `drums: ` and capitalises the first letter.

- [ ] **Step 1:** Implement.
- [ ] **Step 2:** Commit: `git commit -m "Add drums connector helpers: name matching and status line"`

### Task 3: Drums tools

**Files:**
- Create: `supabase/functions/mcp/drums.ts`
- Modify: `supabase/functions/mcp/tools.ts`. At the end of `registerTools`, call `registerDrumsTools(server)`. Export `ok`, `fail`, `json` and `guard` from it, or move them to `supabase/functions/mcp/result.ts` and import them in both files; the builder chooses.

**Interfaces:**
- Consumes: Task 1 RPCs; Task 2 helpers; the views `drums.active_skills`, `drums.open_cycle`, `drums.pool` and `drums.category_days`; the tables `drums.skills`, `drums.skill_steps` and `drums.sessions`; `drm()`, `localToday()` and `OWNER_ID` from `_shared/db.ts`.
- Produces `registerDrumsTools(server: McpServer): void`, registering:
  - **`get_drums()`** returns JSON:
    - `today`;
    - `review`: `{ label_month, due_on, due, weekend_start, weekend_end } | null`;
    - `active`: one entry per `active_skills` row, `[{ id, name, category, state, month_n, steps: [{id, position, title}], recent }]`;
    - `exploring`: `[{ category, skills: [{ id, name, state }] }]`, holding the backlog and done skills of each category whose `category_exploring` is true.
  - **`log_session({ skill: string|number, step?: string|number, minutes: int 1–600, date?: YYYY-MM-DD, note?: string })`**
    1. Resolve `skill` with `matchByName`. The candidates are the active skills plus the exploring categories' skills, so `get_drums` data is built inside the tool.
    2. Resolve `step` with `matchStep` against that skill's steps.
    3. Insert into `drums.sessions`. On a database error, fail with `friendlyDb(error.message)`.
    4. Reply with `logged.` followed by a newline and `formatDrumsStatus(...)`. Build `hitsToday` from `category_days` for `today`, and `review` from `open_cycle`.
  - **`update_session({ id: int, step?, minutes?, date?, note? })`**: only the given fields change. `step` is resolved against the session's skill. Reply with `updated session <id>.` and a status line for that session.
  - **`delete_session({ id: int })`**: reply with `deleted session <id>.` and no status line.
  - **`add_skill({ name: string, category: "technique"|"coordination"|"time_feel", steps: string[] })`**: insert a backlog skill, then call `save_steps_for(OWNER_ID, id, steps as [{title}])` when there are steps. Reply with `added "<name>" (<Category label>, N steps) to the backlog.`
  - **`update_skill({ skill: string|number, name?, category?, steps?: { id?: int; title: string }[] })`**: resolve `skill` across the whole pool. Call `save_skill_for(OWNER_ID, id, name ?? current, category ?? current, steps ?? current steps as {id,title})`. Reply with `updated "<name>".`
- Tool descriptions (exact intent, wording left to the builder):
  - A `DRUMS_SHORTHAND` block with the user's real lines:
    - `"triplets step 3, 20 min, solid by the end"` → `log_session`
    - `"singles step 1 15 min, weak day"` → `log_session` (going back a step is normal)
    - `"yesterday shuffle step 2 10 min"` → `log_session` with `date`
    - `"explored RLRK fills 10 min"` → `log_session`, no step
    - `"that was 30 min, not 20"` → `get_drums`, then `update_session`
    - `"add to pool: 7/8 groove, time, steps: count it, ride only, full groove, with fills"` → `add_skill`
  - Call `get_drums` first when unsure of names.
  - Never invent BPM or ratings.
  - Marking done, the review, songs and passing on happen in the site.

- [ ] **Step 1:** Implement.
- [ ] **Step 2:** Serve the functions locally with `npm run functions:serve`. Run a smoke check with a short script using the MCP client, as in `tests/integration/mcp.test.ts`: `get_drums` returns 4 active skills from the seed, and `log_session({skill:"triplet", step:3, minutes:20})` replies with a line that contains `Triplet coordination · step 3 · 20 min`. Then reset with `npx supabase db reset`.
- [ ] **Step 3:** Update the docs:
  - `docs/modules/drums.md`: set the connector status to built, and add a "Chat" row to "Where things live" and the deploy command `npx supabase functions deploy mcp …`.
  - `README.md`: note that drums is logged in the site and by chat.
- [ ] **Step 4:** Commit: `git commit -m "Add drums tools to the hub connector"`

### Checkpoint: the user tries it

- [ ] When the user says go, deploy:
  - `npx supabase db push --remote --yes`, which applies migration 0011;
  - `npx supabase functions deploy mcp --remote=pnsgmaraqepkoizpsaeg --no-verify-jwt --yes`.
- [ ] Ask the user to log a session and add a skill from the Claude app. **Stop** until they come back.

---

## Phase 2: Tests (only when the user asks)

### Task 4: Database tests

**Files:**
- Modify: `supabase/tests/drums_rules.test.sql`

- [ ] **Step 1:** Add these cases:
  - `save_skill_for saves name, category and steps for the given owner`.
  - `save_skill_for refuses a used step and leaves the name unchanged`.
  - `site save_skill still works through the wrapper`.
  - Review Focus 5:
    - Run `set local role authenticated` with the claims of user u.
    - `throws_ok('select drums.save_skill_for(...)', '42501', …, 'authenticated cannot execute save_skill_for')`.
    - Do the same for `save_steps_for`.
    - Then `reset role`.
- [ ] **Step 2:** Run `npm run test:db`. Expected: all pass.
- [ ] **Step 3:** Commit.

### Task 5: Unit tests for the helpers

**Files:**
- Create: `tests/unit/drums.test.ts`

- [ ] **Step 1:** `matchByName` tests:
  - An exact name wins over a substring: `[Triplets, Triplets fast]`, ref `"triplets"` → Triplets.
  - A unique substring: `"shuffle"` → `Half-time shuffle`.
  - Word prefixes: `"half sh"` → `Half-time shuffle`.
  - Review Focus 1: `"co"` over `[Triplet coordination, Coord linear]` fails with `matches several: Triplet coordination, Coord linear`.
  - No match lists the options.
  - A number matches by id.
- [ ] **Step 2:** `matchStep` tests:
  - `3` and `"3"` → position 3.
  - `"accent"` → the step titled `accent on 1`.
  - No steps → `this skill has no steps yet`.
- [ ] **Step 3:** `formatDrumsStatus` tests:
  - `{skill:'Triplet coordination', stepPosition:3, minutes:20, playedOn:'2026-12-14', today:'2026-12-14', hitsToday:['coordination'], review:{due:false, dueOn:'2026-12-25'}}` → `Triplet coordination · step 3 · 20 min · coord ✓ today · review opens Dec 25`.
  - A past date adds `for Dec 11`.
  - `review: null` → ends with `pick your first skills in the site`.
  - Due → `review is due`.
  - No step → `no step`.
  - `hitsToday` of `['time_feel','technique']` prints `tech time ✓ today`, in category order.
- [ ] **Step 4:** `friendlyDb` test: `'drums: step required for an active skill'` → `'Step required for an active skill'`.
- [ ] **Step 5:** Run `npm test`. Expected: all pass. Commit.

### Task 6: Connector integration tests

**Files:**
- Modify: `tests/integration/mcp.test.ts`

All cases run against the seeded local stack, after `npx supabase db reset`.

- [ ] **Step 1:** Update `lists exactly the 11 tools` to the 17 tools: the 11 existing ones plus the six drums tools.
- [ ] **Step 2:** Add tests:
  - **`get_drums returns the seeded active skills with step ids`:** 4 active skills, and `exploring` includes `technique`.
  - **`log_session logs today and replies with the status line`:** `{skill:"triplet", step:3, minutes:20}` → text contains `Triplet coordination · step 3 · 20 min`. Review Focus 4: with no date, the session's `played_on` equals `get_drums().today`.
  - **`log_session refuses an active skill without a step`:** `isError`, with text `Step required for an active skill`.
  - **`log_session with an ambiguous name logs nothing`** (Review Focus 1): compare the session count before and after.
  - **`log_session explores a backlog technique skill without a step`:** `RLRK fills`, 10 min.
  - **`log_session for yesterday on a skill sent to backlog by today's review is accepted`** (Review Focus 2):
    - Set the owner's open cycle label back one month through the service role.
    - Run the review via `start_cycle` under an owner JWT, or set up the equivalent rows with the service role.
    - Log yesterday's session on the skill sent to backlog → no error.
  - **`update_session changes minutes; delete_session removes it`.**
  - **`add_skill puts a skill with steps in the backlog`:** `pool` shows its `step_count`.
  - **`update_skill refusing a used step leaves the name unchanged`** (Review Focus 3).
- [ ] **Step 3:** Run `npx supabase db reset && npm run test:integration`. Expected: all pass. Commit.
