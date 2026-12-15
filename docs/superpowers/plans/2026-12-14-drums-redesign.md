# Drums Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild every drums screen in the nutrition redesign's look and remove minutes from drums everywhere.

**Architecture:** New screen components in `web/src/modules/drums/` built on `web/src/ui/motion` (Sheet, Segmented, SwipeRow, Toast) and the Tailwind values nutrition uses. `queries.ts` keeps the data layer, minus minutes, plus two reads (Recent, sessions in a date range). One migration drops `drums.sessions.minutes`; the chat tools follow.

**Tech Stack:** React 19 + TypeScript + Tailwind 4, `motion/react` (incl. `Reorder`), Supabase (Postgres views, Edge Function `mcp`), Vite.

**Spec:** [docs/superpowers/specs/2026-12-14-drums-redesign-design.md](../specs/2026-12-14-drums-redesign-design.md). Visual targets: `2026-12-14-drums-redesign-today.html` and `2026-12-14-drums-redesign-screens.html` next to it.

## Global Constraints

- **Phases (Amir's standing rule):** Phase 1 = Tasks 1–7, build only, no new tests; stop for Amir to try it. Phase 2 = deploy, only when Amir says. Phase 3 = tests, only when Amir asks.
- Never deploy, never push, never touch the main checkout `/workspace/hub` (another session works there). Work in `.worktrees/drums-redesign`, branch `drums-redesign`.
- Local Supabase: the shared stack (`nutrition-v1`) belongs to the other session too. Run this branch's migration on a **separate local stack** (worktree-only `project_id` and ports, not committed), never on the shared one.
- Category colours: Technique `#30D158`, Coordination `#64D2FF`, Time & feel `#BF5AF2`. Red `#FF453A` for Delete only. No orange.
- Tiles `#1C1C1E`, radius 22 px; grouped rows on sheets `rgba(120,120,128,.16)` radius 16; separators `rgba(84,84,88,.6)`; secondary text `rgba(235,235,245,.6)`.
- Type: page title 34/41 bold −0.022em; kicker 13/18 semibold uppercase +0.02em secondary; sheet title 22/28 bold; card skill name **15/20 semibold**, max 2 lines; card grey text 13/18, max 2 lines (1 when the name takes 2), then "…"; card text block fixed 78 px tall.
- Copy, verbatim: tabs `Today · Songs · Year · Skills`; sheet button `Log practice`; note placeholder `Note: how did it go?`; date segments `Today · Yesterday · Earlier…`; `All N`; `‹ Back`; `Step`; `Skill`; `Not started · M steps`; `Pick your first skills`; review buttons `Next`, `Start <Month> · N skills`; outcomes `Done · Extend · Backlog`; Year segments `Technique · Coordination · Time`; songs legend `Filled dot: done. Ring: not yet.`; category lock note `Category is fixed once a skill has been in a month.`
- No `window.confirm` anywhere in drums. Destructive or state changes give a toast with Undo (5 s).
- "Today" always from `fetchLocalToday()` (core.local_today), never the browser clock.
- No minutes in any drums type, write, screen, chat tool, status line or seed.

## Review Focus

1. **A skill with 1–2 steps, or 0 steps (exploring a stepless backlog skill):** the short ladder shows what exists without blank rows or crashes; "All N" hidden when N ≤ 3.
2. **Logging a past date ("Earlier…") for a skill that has since been done or sent back:** the database decides; the sheet shows its message in red and stays open.
3. **Undo after delete of the only session of a day:** the calendar cell turns grey, then green again after Undo.
4. **Very long skill and step names:** cards stay the same height with "…"; sheet rows wrap; nothing overflows horizontally at 320 px wide.
5. **Month and week boundaries:** the calendar starts on `week_starts_on` and a month starting on the last weekday still fits (6 rows) in the fixed-height card.

(Phase 3 adds tests for each of these.)

---

### Task 1: Remove minutes from the database, seed and chat

**Files:**
- Create: `supabase/migrations/20261215000013_drums_no_minutes.sql`
- Modify: `supabase/seed_drums.sql`, `supabase/functions/mcp/drums.ts`, `supabase/functions/_shared/drums.ts`

**Interfaces:**
- Produces: `drums.sessions` without `minutes`; `drums.active_skills.recent[]` items `{id, played_on, note, position, title}`; `explored[]` items `{id, played_on, skill_name}`. Status line `statusLine({skill, stepPosition, …})` without minutes.

- [ ] **Step 1:** Migration: `drop view drums.active_skills;` `alter table drums.sessions drop column minutes;` recreate `drums.active_skills` exactly as in `20261212000008_drums_views.sql` minus `se.minutes` in both subselects; re-grant select to `authenticated, service_role`. Replace `drums.check_session()` with the same body, comment reading "Editing only the note of an old session never re-checks the rules."
- [ ] **Step 2:** Seed: drop the minutes column and values from both `insert into drums.sessions` statements.
- [ ] **Step 3:** Chat: remove `minutes` from `log_session` and `update_session` schemas, inserts, patches and selects; from `statusFor`; from `get_drums` output; from tool descriptions/examples ("triplets step 3, solid by the end", "a session is skill · step · an optional note"). `_shared/drums.ts` status line drops `${minutes} min`. `update_session` with nothing to change replies "Nothing to change."
- [ ] **Step 4:** Start the separate local stack (constraint above), `npx supabase db reset`, then check: `psql … -c "\d drums.sessions"` shows no minutes; `select recent from drums.active_skills limit 1` works; `deno check supabase/functions/mcp/index.ts` passes (or `npx tsc` equivalent used by the repo).
- [ ] **Step 5:** Commit "Drop minutes from drums sessions, seed and chat".

### Task 2: Data layer and shared drums UI pieces

**Files:**
- Modify: `web/src/modules/drums/queries.ts`, `web/src/modules/drums/labels.ts`, `web/src/app/modules.ts`
- Create: `web/src/modules/drums/ui.tsx`, `web/src/modules/drums/MonthCal.tsx`
- Delete: `HitRows.tsx`, `parts.tsx` (after Tasks 3–7 stop importing them; delete in Task 7)

**Interfaces:**
- Produces (queries.ts): types without `minutes`; `RecentRow = { id; played_on; note; skill_id; step_id; skill: {name; category}; step: {position; title} | null }`; `useRecent(limit = 5)`; `useCategoryDaysRange(from: string, to: string)` → `CategoryDay[]`; `useToday()` → `string` (local today); `SessionInput = { skillId; stepId; playedOn; note }`; `logSession`, `updateSession`, `deleteSession`, `restoreSession(s: SessionInput)` (re-insert for Undo).
- Produces (labels.ts): `CAT_COLOR: Record<Category, string>`; `relDay(iso, today)` → `'Today' | 'Yesterday' | 'Dec 12'`; `weekdayLong(iso)` → `'Monday, Dec 14'`.
- Produces (ui.tsx): class constants `tile, group, sheetGroup, prow, sec, t2, kicker, title, primary, neutral, danger, field, link`; components `PageHeader({kicker, title, action?})`, `PlusButton({onClick, label})`, `Dot({category, hollow?})`, `Check()`, `ErrorLine({text, onRetry?})`.
- Produces (MonthCal.tsx): `MonthCal({ month: string /* YYYY-MM-01 */, hits: Set<string>, color: string, today: string, weekStart: number, cell?: number /* 11 */, gap?: number /* 3 */, onDay?: (iso) => void })`, SVG as in the mockup.
- Modifies: drums tabs in `modules.ts` to Today/Songs/Year/Skills with 28-grid `iconInner` icons from the mockup.

- [ ] **Step 1:** Write the above; `npm --prefix web run build` passes (old screens still compile against the trimmed types, fixed minimally where they used minutes).
- [ ] **Step 2:** Commit "Drums data layer without minutes, shared UI pieces".

### Task 3: Today and the log sheet

**Files:**
- Create: `web/src/modules/drums/today/Today.tsx`, `today/SkillCard.tsx`, `today/LogSheet.tsx`, `today/StepPicker.tsx`
- Modify: `DrumsRoutes.tsx` (index → new Today)

**Interfaces:**
- Consumes: Task 2 hooks and pieces.
- Produces: `LogSheet({ open, onClose, target: { mode: 'log'; skill: ActiveSkill } | { mode: 'explore'; category: Category } | { mode: 'edit'; session: RecentRow }, onSaved })` — reused by Year (Task 6). `RecentList({ rows, today, onOpen })`.

- [ ] **Step 1:** Today per spec §6.1: header, review banner, first-run tile, cards (fixed 78 px text block, line clamps with the "name takes 2 lines → grey 1 line" rule measured after layout), Recent.
- [ ] **Step 2:** LogSheet per §6.2: short ladder, All N full list inside the same Sheet (grow by switching the body; no inner scrollbar; scroll to current), date segmented + date input for Earlier (max = today), note, Log practice / Save + Delete with Undo, explore mode skill list + New skill…, error line.
- [ ] **Step 3:** Run on the separate stack, sign in as the seed user, log / edit / delete / undo, check the calendar updates. Headless screenshot at 390×844 matches the Today mockup.
- [ ] **Step 4:** Commit "Drums Today and log sheet in the new design".

### Task 4: Skills and the skill editor

**Files:**
- Create: `web/src/modules/drums/skills/Skills.tsx`, `skills/SkillEditor.tsx`
- Modify: `DrumsRoutes.tsx`; the "Skill" link in LogSheet opens `SkillEditor`

**Interfaces:**
- Produces: `SkillEditor({ open, skillId: number | null, onClose, onSaved })`.
- Consumes: `poolHints` (move from old `Skills.tsx` into `labels.ts`).

- [ ] **Step 1:** Skills per §6.3; editor per §6.4 (Reorder steps by handle, swipe to delete a step, Add step focuses the new row, state buttons with Undo toasts).
- [ ] **Step 2:** Try: add skill, rename, reorder, delete a used step (DB refuses → red line), mark done + Undo, pass on + Undo. Screenshot.
- [ ] **Step 3:** Commit "Drums Skills and skill editor in the new design".

### Task 5: Songs

**Files:** Create `web/src/modules/drums/songs/Songs.tsx`, `songs/SongEditor.tsx`; modify `DrumsRoutes.tsx`.

- [ ] **Step 1:** Per §6.5; Delete with Undo re-creates the song and its skill links.
- [ ] **Step 2:** Try add / edit / delete / undo. Screenshot. Commit "Drums Songs in the new design".

### Task 6: Year

**Files:** Create `web/src/modules/drums/year/Year.tsx`, `year/DaySheet.tsx`; modify `DrumsRoutes.tsx`.

**Interfaces:** Consumes `MonthCal`, `useCategoryDaysRange`, `useSessionsOn`, `LogSheet` (edit mode), `useCycleSummaries`.

- [ ] **Step 1:** Per §6.6: rolling 12 months, segmented category, tap a day → DaySheet → session → LogSheet edit; Months list.
- [ ] **Step 2:** Try it; screenshot. Commit "Drums Year in the new design".

### Task 7: Monthly review, cleanup, docs

**Files:** Create `web/src/modules/drums/review/Review.tsx`; delete old `Home.tsx`, `LogSheet.tsx`, `Skills.tsx`, `SkillEditor.tsx`, `Songs.tsx`, `Year.tsx`, `Review.tsx`, `HitRows.tsx`, `parts.tsx` and their now-obsolete `*.test.tsx`; modify `DrumsRoutes.tsx`, `docs/modules/drums.md`.

- [ ] **Step 1:** Review per §6.7 (outcome Segmented with hidden thumb until chosen, pick rows, swipe to Pass on with Undo, reasons under Start, first-use and not-due states).
- [ ] **Step 2:** Delete the old screens and tests; `npm --prefix web run build` and `npx tsc -p web` clean; `grep -ri minute web/src/modules/drums supabase/functions/mcp/drums.ts` finds nothing.
- [ ] **Step 3:** `docs/modules/drums.md`: status line for the redesign, "no minutes" in §Sessions and the chat section, and a "Deploy (redesign)" block with the order from spec §7.
- [ ] **Step 4:** Headless screenshots of every screen at 390×844; fix overlaps. Commit "Drums review in the new design; remove the old screens".
- [ ] **Step 5:** Write `docs/superpowers/plans/2026-12-14-drums-redesign-handoff.md` (what's done, how to run it, what Amir should try, open questions, Phase 2/3 notes). Commit. **Stop: Phase 1 done.**
