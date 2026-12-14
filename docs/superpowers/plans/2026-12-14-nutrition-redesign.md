# Nutrition Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the nutrition web app as the approved Apple-style design: Today · Progress · Plan tabs, a laptop side-by-side layout, in-app food logging with meals that Claude estimates later, and an off-pace rule with a configurable tolerance.

**Architecture:** One new migration adds `pending` food entries and the two-way off-pace rule to the existing views, so the views stay the single source of KPIs. The connector learns about pending meals and the new target. The web module is rewritten around a small motion kit (Motion springs and gestures: sheet, swipe row, pager, ring) and a hand-drawn SVG chart. Recharts is removed.

**Tech Stack:** Supabase (Postgres views, Edge Functions on Deno), Vite + React 19 + TypeScript + Tailwind 4, React Router 7, `motion` (import from `motion/react`).

**Spec:** [docs/superpowers/specs/2026-12-12-nutrition-redesign-design.md](../specs/2026-12-12-nutrition-redesign-design.md). The reference demo next to it, [2026-12-14-nutrition-redesign-demo.html](../specs/2026-12-14-nutrition-redesign-demo.html), is the visual and motion target: open it while building every screen, and copy its wording. Read both first.

**Order (Amir's rule):** Phase 1 builds everything with **no tests**. Then **stop** and let Amir use it locally on his iPhone and laptop. Phase 2 (deploy) runs only when he says so. Phase 3 (all tests) runs only when he asks. Phase 1 deletes the old screens' tests along with the screens; the new tests come in Phase 3.

## Global Constraints

- **Paths differ from the spec.** Since the spec was written, main gained a module switcher (Nutrition | Drums), and nutrition lives under `/nutrition`. Routes: `/nutrition` (Today), `/nutrition/day/:date` (a past day, `YYYY-MM-DD`), `/nutrition/progress`, `/nutrition/plan`. `/nutrition/edit` and the old `/edit` redirect to `/nutrition/plan`. Tabs, in order: **Today · Progress · Plan**.
- Don't touch the drums module's pages. The shared frame in `Shell.tsx` (module switcher header, bottom tab bar) is restyled for both modules. **(call)** It's one component, and two looks side by side would be odd.
- Never edit applied migrations. `20261214000011_drums_owner_saves.sql` (drums v1.1) is already applied in production, so ours is `supabase/migrations/20261214000012_nutrition_redesign.sql`.
- **Branch base:** this branch sits on `drums-mcp` (drums v1.1 chat tools, live in production, not yet merged to main). `tools.ts` there already imports `fail`, `guard`, `json`, `ok` from `./result.ts` and calls `registerDrumsTools(server)`; keep both. **Never deploy `mcp` from a branch without the drums tools**: production would lose them. Merge order: `drums-mcp` into main first, then this branch.
- "Today" is always `core.local_today` (web: `fetchLocalToday()`), never the browser clock.
- The views are the single source of KPIs. There are two exceptions only: the optimistic ring adjustment after a write (Task 5), and the scrub, which reads past rows.
- Colours: background `#000`, tiles `#1C1C1E`, accent green `#30D158`, orange `#FF9F0A` (surplus, off pace, pending), cyan `#64D2FF` (protein, weight line), destructive `#FF453A`. Status always also shows by shape: solid = tagged/eaten, dashed = estimate/pending.
- Motion: default spring is critically damped (`{ type: 'spring', bounce: 0, visualDuration: 0.35 }`). Use `bounce: 0.15` only after a flick (release speed > 300 px/s). Gestures track 1:1, can be interrupted, and hand their release velocity to the spring. Edges rubber-band. Feedback on press (scale 0.96). `<MotionConfig reducedMotion="user">` wraps the app. With reduced motion, nothing recedes behind sheets, and day changes cross-fade. With `prefers-reduced-transparency`, materials become solid `#1C1C1E`.
- Laptop layout from **900 px** wide.
- The provisional rule is unchanged: midpoint ≤ budget − 100 → deficit; within ±100 → even; > budget + 100 → surplus.
- New target key: `pace_tolerance_kg_per_week`, default **0.25** when unset.
- Copy, exactly as in the spec and demo:
  - "kcal left" / "kcal over" / "kcal under budget" (past day) / "kcal eaten" (no budget)
  - "N g protein to go" / "protein target hit" / "protein short" (past day)
  - "1 meal to estimate · not counted yet" (plural: "2 meals to estimate · not counted yet")
  - "Set your goal to start"
  - "Need 7 weigh-ins · N so far"
  - "Not trending down yet"
  - "Budget probably ~N kcal too high"
  - "Losing faster than planned · budget could be ~N kcal higher"
  - "added later"
  - "Dinner usually goes unlogged. That's expected."
  - "Missed something? Add it here or tell Claude."

## Review Focus

These are the cases the spec implies that are most likely to bite. Their tests are in Phase 3, in the task named after each line.

1. **A meal saved with only some numbers.** Rules:
   - "kcal from" alone means low = high.
   - kcal without protein saves protein as 0.
   - Protein without any kcal doesn't save: show "Add kcal too, or clear protein to leave it for Claude."
   - Nothing filled in saves as pending.
   - "to" less than "from" swaps them.

   (Task 14)
2. **A past day after a target change.** A past day's ring and status use that day's budget (`daily_summary.budget`), not today's. Changing the budget today must not repaint last week. (Task 13, Task 14)
3. **A failed write after the ring already moved.** If an add, edit, delete or undo fails, the ring and totals return to the view's numbers, and an error shows. Nothing stays on screen that the database doesn't have. (Task 14)
4. **Off-pace edges.**
   - Exactly at the tolerance doesn't count as off pace (the comparison is strict).
   - Only one of the two weeks off means no card and no orange.
   - An unset tolerance uses 0.25.
   - A tolerance changed today applies to today's check.

   (Task 13)
5. **Around midnight in Amir's timezone.** "Today", the week strip, the 14-day tag window and "added later" all come from `core.local_today` and the `timezone` setting, so a UTC or browser clock on the other side of midnight gives the same screen. (Task 13, Task 14)

---

## Phase 1: Build (no tests)

### Task 1: Database: pending meals and the two-way off-pace rule

**Files:**
- Create: `supabase/migrations/20261214000012_nutrition_redesign.sql`
- Modify: `supabase/seed.sql` (add one pending entry today, and a `pace_tolerance_kg_per_week` target of 0.25)
- Modify: `docs/modules/nutrition.md` (Budget check section, `food_entries` kinds, targets list: match the spec's "Off pace" and "Meals to estimate")

**Interfaces:**
- Produces:
  - `food_entries.kind` accepts `'pending'`. `kcal_low`, `kcal_high` and `protein_g` are nullable, and null exactly when `kind = 'pending'`.
  - `daily_summary` and `today` gain a last column `pending_count int`.
  - `progress` gains last columns `pace_tolerance numeric` and `off_pace text` (`'slow' | 'fast' | null`). `budget_hint_kcal` becomes the magnitude for either direction.
  - `warnings` gains code `pace_ahead`, also at priority 1.

- [ ] **Step 1: Table change.** Drop `not null` and the `protein_g` default. Widen the `kind` check. Add `check ((kind = 'pending') = (kcal_low is null and kcal_high is null and protein_g is null))`. Existing rows already satisfy it.
- [ ] **Step 2: Views.** `create or replace view` each of `daily_summary`, `today`, `progress` and `warnings`, keeping every existing column in its order and appending the new ones. `week_balance` and `pace_line` depend on these, so don't reorder. Pending rows already drop out of `sum()` because their values are null. `pending_count` = `count(*) filter (where kind = 'pending')` per day.
- [ ] **Step 3: Off-pace rule** in `progress`. It replaces the old 0.15 condition. Loss rates are `-rate_kg_wk` and `-rate_prev`:

```sql
tol := coalesce(core.target_at(user_id, 'pace_tolerance_kg_per_week', today), 0.25)
gate := first_day <= today - 13 and rate_kg_wk, rate_prev, target_rate all not null
off_pace := case when gate and -rate_kg_wk < target_rate - tol and -rate_prev < target_rate - tol then 'slow'
                 when gate and -rate_kg_wk > target_rate + tol and -rate_prev > target_rate + tol then 'fast' end
budget_hint_kcal := case when off_pace is not null
                         then round((abs(target_rate - (-rate_kg_wk)) * 7700 / 7) / 50) * 50 end
```

- [ ] **Step 4: Warnings.** `pace_behind` (where `off_pace = 'slow'`) keeps its current wording. Add `pace_ahead` (where `off_pace = 'fast'`): `losing X/wk vs Y planned, budget could be ~N higher`. `no_weigh_in` and `unconfirmed` stay as they are.
- [ ] **Step 5:** Run `npx supabase db reset`. Expected: migrations and seed apply with no error. Then check `select off_pace, pace_tolerance, budget_hint_kcal from nutrition.progress;` and `select day, pending_count from nutrition.daily_summary order by day desc limit 2;` (today shows 1).
- [ ] **Step 6:** Commit: `git commit -m "Add pending meals and two-way off-pace rule"`

### Task 2: Connector: meals to estimate and pace tolerance

**Files:**
- Modify: `supabase/functions/mcp/tools.ts`
- Modify: `supabase/functions/_shared/status.ts`, `supabase/functions/_shared/queries.ts`

**Interfaces:**
- Consumes: Task 1's `pending` kind.
- Produces:
  - `StatusInput.pendingCount: number` (all pending entries, any day).
  - `formatStatus` appends `"1 meal to estimate"` / `"N meals to estimate"` when > 0.
  - New tool `list_pending_food()` returns `[{ id, eaten_on, description }]`, oldest first.

- [ ] **Step 1:** `set_target`: add `pace_tolerance_kg_per_week` to the key enum. The description says it's how far the weekly rate may drift, either way, before the budget hint.
- [ ] **Step 2:** `update_food_entry`: on a pending entry, require `kcal_low`, `kcal_high` and `protein_g` together, and set `kind = 'estimate'` in the same update. If one is missing, fail with `"a meal to estimate needs kcal_low, kcal_high and protein_g together"`.
- [ ] **Step 3:** Add `list_pending_food`. Its description: meals Amir logged in the app without numbers; estimate each from its description as a range and save it with `update_food_entry`.
- [ ] **Step 4:** `getStatusInput` counts pending entries. `get_today` includes pending entries (they come through as `kind: 'pending'`). Add one line to `SHORTHAND`: when the status line mentions meals to estimate, call `list_pending_food` and estimate them.
- [ ] **Step 5:** Run `npm run functions:serve` and, through the MCP JSON-RPC used in v1 (`tools/call`), call `list_pending_food`, then `update_food_entry` with all three numbers. Expected: the entry's kind becomes `estimate`, and the status line drops "meal to estimate".
- [ ] **Step 6:** Commit: `git commit -m "Connector: list and estimate pending meals, pace tolerance target"`

### Task 3: Frame, routes and dependencies

**Files:**
- Modify: `web/package.json` (add `motion`, remove `recharts`), `web/src/app/modules.ts`, `web/src/app/Shell.tsx`, `web/src/index.css` (or the global stylesheet: tokens and `#000` background)
- Create: `web/src/modules/nutrition/NutritionRoutes.tsx`, `web/src/ui/useWide.ts`
- Delete: `web/src/modules/nutrition/Today.tsx`, `Progress.tsx`, `Edit.tsx`, `Warnings.tsx` and their `*.test.tsx`. Their logic is rebuilt in Tasks 6–10. Read them first for query and write details.

**Interfaces:**
- Produces:
  - `useWide(): boolean` (true at `(min-width: 900px)`, live).
  - `NutritionRoutes` mounted at `/nutrition/*`, with child routes `index` (Today), `day/:date`, `progress`, `plan`, and `edit` → redirect to `plan`. Placeholders until later tasks.
  - The Shell's outer element carries `data-recede` (the sheet scales it; see Task 4).

- [ ] **Step 1:** `npm --prefix web install motion` and `npm --prefix web uninstall recharts`.
- [ ] **Step 2:** In `modules.ts`, nutrition's tabs become Today `/nutrition`, Progress `/nutrition/progress`, Plan `/nutrition/plan`. Use the demo's tab icons.
- [ ] **Step 3:** In `Shell.tsx`:
  - Route `/nutrition/*` to `NutritionRoutes`, and redirect `/edit` to `/nutrition/plan`.
  - When the module is nutrition and `useWide()`, widen the container from `max-w-xl` to the full width (max 1200 px) and hide the bottom tab bar.
  - Restyle the header and tab bar as translucent material (`backdrop-blur`, `rgba(22,22,24,.72)`), with the active tab in `#30D158`.
  - Wrap the app in `<MotionConfig reducedMotion="user">`.
- [ ] **Step 4:** Run `npm --prefix web run build`. Expected: passes. In `npm run web:dev`, check: the three tabs, drums unchanged, and `/nutrition/edit` lands on Plan.
- [ ] **Step 5:** Commit: `git commit -m "Nutrition: new tabs and routes, Motion in, Recharts out"`

### Task 4: Motion kit

**Files:**
- Create: `web/src/ui/motion/springs.ts`, `Sheet.tsx`, `SwipeRow.tsx`, `usePager.ts`, `Toast.tsx`, `Segmented.tsx`, `ArcRing.tsx`, `index.ts`

**Interfaces:**
- Produces:
  - `SPRING`, `FLICK_SPRING`, and `project(velocity: number): number`, which is the demo's projection: `(v / 1000) * 0.998 / (1 - 0.998)`.
  - `rubber(offset: number, dimension: number): number`, the demo's formula with c = 0.55.
  - `<Sheet open onClose title? children>`. It portals to `body`, drags down to dismiss (close when the projected position passes half its height), and uses a scrim at 0.45. While open it scales `[data-recede]` to 0.94 with a 12 px offset and 34 px corner radius (0.97 / 18 px when wide). It's centered at 480 px wide when wide. A sheet taller than the screen scrolls, and then drags only from its top 56 px.
  - `<SwipeRow onDelete onTap children>`. Swiping left reveals Delete at −88 px. Past 55 % of the width it deletes. It rubber-bands to the right. A vertical move cancels the swipe, so the list scrolls.
  - `usePager({ canPrev, canNext, onPrev, onNext })`, which returns `{ bind, x }` for horizontal paging. The threshold is 30 % of the width, projected. It rubber-bands where it can't go.
  - `<Toast>` and `useToast(): { show(text: string, undo?: () => void): void }` with 5 s for undo and 2.5 s otherwise.
  - `<Segmented options value onChange>`, whose thumb is driven by a spring.
  - `<ArcRing radius stroke value={0..1} color trackColor dashed? />`, an SVG arc whose value follows a spring and starts at 12 o'clock.

- [ ] **Step 1:** Build each primitive with `motion/react` (`useMotionValue`, `animate`, `useDragControls`, or pointer events where Motion's drag doesn't fit, as in SwipeRow). Port the gesture behaviour from the demo's `rowEl`, `dragSheet` and `daySwipe`. Wrap the Toast host and Sheet portal in a `MotionKitProvider` that `Shell` renders once.
- [ ] **Step 2:** Run `npm --prefix web run build`. Expected: passes.
- [ ] **Step 3:** Commit: `git commit -m "Add motion kit: sheet, swipe row, pager, toast, segmented, ring"`

### Task 5: Nutrition data layer

**Files:**
- Modify: `web/src/modules/nutrition/queries.ts` (types gain `pending_count`, `off_pace`, `pace_tolerance`; `kind` includes `'pending'`)
- Create: `web/src/modules/nutrition/writes.ts`, `web/src/modules/nutrition/useDay.ts`

**Interfaces:**
- Consumes: Task 1's columns.
- Produces:
  - `useDay(date: string)` returns:
    - `summary: DailySummaryRow | null`
    - `entries: FoodEntry[]`
    - `budget: number | null`: the day's own budget from `daily_summary`, or `core.target_at` for a day with no row.
    - `proteinTarget: number | null`
    - `totals: { lo; hi; mid; protein; pending }`
    - `apply(change: LocalChange): void`
    - `reload(): void`
    - `error: string | null`
  - `type LocalChange = { kcalLo: number; kcalHi: number; protein: number; pending: number }` (signed deltas). `totals` = the view's numbers + the deltas applied since the last reload. A reload clears them. A failed write calls `reload()` and sets `error`.
  - `useWeekStrip(anchor: string)` returns 7 days of the week containing `anchor` (`core.week_start`), each `{ day, status, confirmed, kcalMid }`, plus `balance`.
  - `useTimezone(): string | null` (the `timezone` setting).
  - `isAddedLater(e: FoodEntry, tz: string): boolean`: `eaten_on` is before the local date of `logged_at` in `tz`.
  - Writes, each returning `Promise<void>` and throwing a readable `Error`:
    - `addProduct(day, productId, count)`: same row shape as the connector's `log_food`.
    - `addMeal(day, { text, lo, hi, protein } | { text })`: the second form saves as pending.
    - `updateEntry(id, patch)`: a pending entry given numbers becomes `estimate`.
    - `deleteEntry(id): Promise<FoodEntry>`
    - `restoreEntry(e: FoodEntry)`: re-inserts the same values (new id).
    - `setTag(day, status)`, `clearTag(day)`
    - `setTarget(key, value)` (`valid_from` = local today), `setSetting(key, value)`
    - `saveProduct(p)`, `setProductActive(id, active)`

- [ ] **Step 1:** Implement the hooks on top of `useQuery`. Write the meal-number rules from Review Focus 1 as `parseMealInput(raw: { text; lo; hi; protein }): { ok: true; value } | { ok: false; error: string }` in `writes.ts`.
- [ ] **Step 2:** Run `npm --prefix web run build`. Expected: passes.
- [ ] **Step 3:** Commit: `git commit -m "Nutrition data layer: day model, optimistic totals, writes"`

### Task 6: Day view (Today and past days)

**Files:**
- Create: `web/src/modules/nutrition/day/DayView.tsx`, `BudgetRing.tsx`, `WeekStrip.tsx`, `FoodLog.tsx`, `FoodSheet.tsx`

**Interfaces:**
- Consumes: Tasks 4 and 5.
- Produces: `<DayView date?: string>` (no date = today), used by the `index` and `day/:date` routes.

- [ ] **Step 1: Layout.** Build it as in the spec's "Today and past days" and the demo:
  - kicker date, then the title (Today, or the weekday) with a **Today** pill on past days
  - week strip (mini rings: solid = tagged, dashed = estimate; tap a day to open it)
  - the double ring; tap it to switch between kcal and protein
  - the "N meals to estimate · not counted yet" pill under the ring
  - Eaten / Protein tile
  - Tag tile (Task 7; leave a slot)
  - Food tile with **+**
  - First run (no budget or targets): a "Set your goal to start" tile that links to Plan, and the ring shows "kcal eaten". With no protein target, hide the inner ring.
- [ ] **Step 2: Day changes.** The ring area (ring + totals) uses `usePager`: swipe right for the day before, left for the day after, rubber-banding at today and at the earliest day with a `daily_summary` row. **(call)** That earliest day is the lower bound. Navigating sets the URL (`/nutrition/day/:date`, or `/nutrition` for today). Content enters from the left for earlier days and from the right for later ones. Tapping the Today tab while on Today returns to today. The strip shows the week of the viewed day.
- [ ] **Step 3: Food log.**
  - Each row is a `SwipeRow` showing description, time or "added later", kcal or range, and protein. Pending rows show the dashed orange "?" and "to estimate · Claude fills it in next chat".
  - Tap opens `FoodSheet` to edit: a counter for products; text and numbers for meals. Both have Save and Delete.
  - **+** opens `FoodSheet` to add: steppers for active products, then "Or describe a meal", and an **Edit** link that goes to Plan › Products.
  - Every write calls `apply()` first, then the write, then `reload()`.
  - Delete shows "Deleted …" with **Undo** (`restoreEntry`).
- [ ] **Step 4:** In `npm run web:dev` with the seed, check by hand:
  - The pending seed entry shows the "?" row and the pill.
  - Adding a meal with numbers moves the ring right away.
  - Swipe-delete, then Undo, restores the row.
  - A past day shows "kcal under budget".
- [ ] **Step 5:** Commit: `git commit -m "Nutrition day view: ring, week strip, food log and sheets"`

### Task 7: Tag tile that slides on its own

**Files:**
- Create: `web/src/modules/nutrition/day/TagTile.tsx`
- Modify: `web/src/modules/nutrition/day/DayView.tsx`, `WeekStrip.tsx`

**Interfaces:**
- Consumes: `setTag`, `clearTag`, `useDay` (for the tile's own day), `usePager`.
- Produces: `<TagTile viewedDay today onDayChange?(day)>`. It keeps its own `tagDay` state, which resets to `viewedDay` whenever that changes.

- [ ] **Step 1:** Build it as in the spec's tag-tile bullets and the demo:
  - The header shows "Today · Sat, Dec 12", "Yesterday · Fri, Dec 11" or "Thu, Dec 10", with ‹ › buttons.
  - Deficit / Even / Surplus: dashed = provisional, solid = tagged. Tapping the tagged one clears it.
  - The tile pages on its own over the last 14 days (`today − 13` … today), rubber-banding at both ends.
  - The week strip outlines `tagDay` in green while it differs from the viewed day.
  - On today, the note lists earlier days with a status but no tag: "Thursday and Friday aren't tagged yet. Slide back to tag."
  - Tapping a status pops its dot.
- [ ] **Step 2:** Check by hand: tag yesterday from Today and watch the strip's mini ring turn solid. Open a past day and confirm the tile follows it.
- [ ] **Step 3:** Commit: `git commit -m "Tag tile slides through the last 14 days"`

### Task 8: Progress

**Files:**
- Create: `web/src/modules/nutrition/progress/Progress.tsx`, `GoalRing.tsx`, `WeightChart.tsx`, `chartScale.ts`

**Interfaces:**
- Consumes: `useProgress`, `useWeightSeries`, `usePaceLine`, `useWarnings`, and the motion kit.
- Produces:
  - `<Progress wide?: boolean>`
  - `chartScale({ width, height, xMax, yMin, yMax }): { x(i: number): number; y(kg: number): number; indexAt(px: number): number }`, with the demo's margins (L 4, R 34, T 14, B 22).

- [ ] **Step 1: Goal ring and tiles.**
  - The goal ring fills from `start_weight` to `goal_kg` using `current_avg`.
  - A white tick sits at today's `pace_line.expected_kg`.
  - The center shows the 7-day average and "N% of the way to {goal}".
  - The Rate tile and the Goal tile ("~N wks", "around {date}"; tapping it scrolls to the chart and selects To goal).
  - Orange (arc, track and rate) only when `off_pace` is not null.
  - Cards from `warnings`: `pace_behind` / `pace_ahead` use the two copy lines from Global Constraints, with the view's text as the subline. `no_weigh_in` uses its text. `unconfirmed` is not shown.
- [ ] **Step 2: Chart.** Hand-drawn SVG:
  - weigh-in dots and the `avg_7d` line in cyan
  - the plan band from `pace_line`, ±0.25 kg
  - the goal line, dashed
  - the dashed projection and ETA label in To goal, only when `eta_weeks` is not null
  - **Last 4 weeks / To goal** via `Segmented`. One spring value from 0 to 1 interpolates `xMax` and `yMin`, as in the demo's `chart()`.
  - Scrub: pointer down or move picks `indexAt`, and the ring, tick and center follow that day's `avg_7d` and `expected_kg` with a fast spring. On release, everything springs back to today.
- [ ] **Step 3: States.**
  - No targets or no cut start: "Set your goal to start" with an Open Plan button.
  - `rate_kg_wk` null: "Need 7 weigh-ins · N so far" (`weigh_ins_14d`), with no projection. The chart title reads "Since the start" when there are fewer than 28 days.
  - No ETA with a rate: "Not trending down yet".
- [ ] **Step 4:** Check by hand with the seed. Then temporarily set `pace_tolerance_kg_per_week` to 0.05 through Plan or SQL to see the orange state and its card.
- [ ] **Step 5:** Commit: `git commit -m "Nutrition Progress: goal ring, off-pace state, hand-drawn chart with zoom and scrub"`

### Task 9: Plan

**Files:**
- Create: `web/src/modules/nutrition/plan/Plan.tsx`, `PlanSheets.tsx`
- Modify: `web/src/app/Account.tsx` only if it needs to render inside a sheet

**Interfaces:**
- Consumes: `setTarget`, `setSetting`, `saveProduct`, `setProductActive`, and the existing `AccountSection` from `app/Account.tsx`.
- Produces: `<PlanList inSheet?: boolean>`, used by the Plan tab and by the laptop's gear sheet.

- [ ] **Step 1:** Grouped lists as in the demo:
  - **Targets**: Goal weight, Rate, Daily budget, Protein, Pace tolerance (shown as "±0.25 kg/wk"). Unset values show an orange "Not set". A note under the group: "A change applies from today. Past days keep the targets they had."
  - **Products**: hidden products are dimmed and marked "· hidden"; the group ends with **Add product**.
  - **Plan settings**: Cut start date, Timezone.
  - **Account** (opens `AccountSection` in a sheet), then **Sign out**.
- [ ] **Step 2:** Every row opens a sheet editor with the demo's fields, help text and limits:
  - goal 40–200
  - rate 0.1–1.5
  - budget 1000–5000
  - protein 30–400
  - tolerance 0.05–1

  The product editor has name, aliases (comma-separated), kcal and protein, plus Hide/Show. In the laptop's gear sheet, Save returns to the Plan list; on the phone it closes the sheet.
- [ ] **Step 3:** Check by hand: change the budget and confirm Today's ring and "/ 2,000" update while a past day keeps its old budget. Add a product and find it in the + sheet.
- [ ] **Step 4:** Commit: `git commit -m "Nutrition Plan tab: targets, products, settings, account"`

### Task 10: Laptop layout

**Files:**
- Modify: `web/src/modules/nutrition/NutritionRoutes.tsx`, `progress/Progress.tsx`

**Interfaces:**
- Consumes: `useWide`, `DayView`, `Progress`, `PlanList`, `Sheet`.

- [ ] **Step 1:** When `useWide()`:
  - The day view (today, or the `day/:date` route's day) sits in a 400 px column on the left, with Progress filling the rest.
  - In Progress, the ring and tiles sit in one row and the chart spans the full width below them.
  - A gear button in the Progress header opens `PlanList` in a `Sheet`.
  - `/nutrition/progress` and `/nutrition/plan` render the same split; `plan` also opens the sheet.
- [ ] **Step 2:** Check by hand at 1100 × 700 and at 899 px wide (phone layout).
- [ ] **Step 3:** Commit: `git commit -m "Nutrition laptop layout: day and Progress side by side"`

### Stop here

Run `npm --prefix web run build` (passes) and `npm run web:dev`, and give Amir the local URL. Tell him to open it on his iPhone over the LAN using the Vite `--host` URL. **Wait for his feedback** and fix what he asks before Phase 2.

---

## Phase 2: Deploy (only when Amir says so)

### Task 11: Ship

- [ ] **Step 0:** Check that `drums-mcp` is merged into main (`git branch --merged main | grep drums-mcp`). If it isn't, stop and tell Amir: the drums v1.1 tests and merge come first. Then rebase this branch onto main.
- [ ] **Step 1:** `npx supabase db push --remote --yes` (the one new migration, never the seed).
- [ ] **Step 2:** `npx supabase functions deploy mcp widget --remote=pnsgmaraqepkoizpsaeg --no-verify-jwt --yes` (the status line and warnings changed).
- [ ] **Step 3:** `npm --prefix web run build && npx wrangler pages deploy web/dist --project-name amiraharon-hub --branch main`
- [ ] **Step 4:** In the Claude app, ask "what's my status?". Expected: the status line shows, and `list_pending_food` appears among the connector's tools. Open the site on the iPhone home-screen app and check that Today loads.
- [ ] **Step 5:** Update the "Running it" section of `docs/modules/nutrition.md` if any command changed. Commit.

---

## Phase 3: Tests (only when Amir asks)

### Task 12: Connector tests

**Files:**
- Modify: `tests/unit/status.test.ts`, `tests/integration/mcp.test.ts`

- [ ] **Step 1:** Unit tests:
  - `formatStatus({ …, pendingCount: 1 })` ends with `" · 1 meal to estimate"`.
  - With `pendingCount: 3`, it ends with `" · 3 meals to estimate"`.
  - With 0, nothing is added.
- [ ] **Step 2:** Integration tests:
  - `list_pending_food` returns the seeded pending entry.
  - `update_food_entry` with only `kcal_low` on a pending entry fails with the exact message from Task 2.
  - With all three numbers, it succeeds, and `kind` becomes `estimate`.
  - `set_target` accepts `pace_tolerance_kg_per_week`.
- [ ] **Step 3:** Run `npm test && npm run test:integration`. Expected: all pass. Commit.

### Task 13: Database tests

**Files:**
- Create: `supabase/tests/nutrition_redesign.test.sql` (pgTAP, same style as `nutrition_weight.test.sql`)

- [ ] **Step 1: Pending entries.** Inserting `kind = 'pending'` with numbers fails the check. An `estimate` row without numbers fails. A pending row adds 0 to `kcal_mid`, and `pending_count` is 1 in both `daily_summary` and `today`.
- [ ] **Step 2: Off pace** (Review Focus 4). Seed weigh-ins so that:
  - Both weeks' loss is 0.30 against a target of 0.6, with the tolerance unset: `off_pace = 'slow'`, `budget_hint_kcal = 350`.
  - Both weeks' loss is 0.95: `'fast'`, 400.
  - Only the current week is off: null.
  - Loss is exactly target − tolerance: null.
  - Tolerance set to 0.4 today with loss 0.30: null.

  Also check that `warnings` has `pace_ahead` with the "budget could be ~N higher" text.
- [ ] **Step 3: Past budget** (Review Focus 2). Insert a budget target 2000 valid from 10 days ago and 1800 valid from today. A day 5 days ago reports `budget = 2000`, and its provisional status uses 2000.
- [ ] **Step 4: Midnight** (Review Focus 5). With `timezone = 'Asia/Jerusalem'`, an entry logged at 23:30 local on day D and another at 00:30 local on D+1 land on D and D+1 in `daily_summary`, whatever the session's UTC date.
- [ ] **Step 5:** Run `npm run test:db`. Expected: all pass. Commit.

### Task 14: Web tests

**Files:**
- Create: `web/src/modules/nutrition/writes.test.ts`, `day/DayView.test.tsx`, `day/TagTile.test.tsx`, `progress/Progress.test.tsx`, `plan/Plan.test.tsx`
- Modify: `web/src/app/App.test.tsx` (new tab labels and routes)

Mock Supabase the way the deleted v1 tests did (`web/src/test/setup.ts` and the v1 `*.test.tsx` in git history: `git show HEAD~N:web/src/modules/nutrition/Today.test.tsx`).

- [ ] **Step 1:** `parseMealInput` (Review Focus 1):
  - `{text:'x', lo:'', hi:'', protein:''}` gives pending.
  - `{lo:'400'}` gives lo = hi = 400 and protein 0.
  - `{lo:'600', hi:'400'}` swaps to 400–600.
  - `{protein:'30'}` alone gives the exact error message.
- [ ] **Step 2:** DayView:
  - It renders "kcal left · ±N" from the `today` row, and "1 meal to estimate · not counted yet" when `pending_count = 1`.
  - A past day renders "kcal under budget" and uses that row's budget (Review Focus 2).
  - Adding a meal updates "Eaten" before the write resolves. When the write rejects, the number returns to the view's value and an error shows (Review Focus 3).
  - Deleting shows Undo, and Undo calls `restoreEntry` with the deleted row.
  - "Today" comes from `core.local_today`, not `Date.now()` (Review Focus 5; mock the RPC to a date different from the system clock, as v1's Edit test did).
- [ ] **Step 3:** TagTile:
  - ‹ moves to yesterday without changing the day view's title.
  - Tapping Surplus calls `setTag(yesterday, 'surplus')`; tapping it again calls `clearTag`.
  - › is disabled on today, and ‹ is disabled at today − 13.
- [ ] **Step 4:** Progress:
  - `off_pace = 'fast'` renders "Losing faster than planned · budget could be ~400 kcal higher".
  - `rate_kg_wk = null` with `weigh_ins_14d = 4` renders "Need 7 weigh-ins · 4 so far".
  - With no progress row, it renders "Set your goal to start".
- [ ] **Step 5:** Plan:
  - Saving Pace tolerance 0.3 calls `setTarget('pace_tolerance_kg_per_week', 0.3)`.
  - 2 is rejected with "Use a number from 0.05 to 1."
  - Hiding a product calls `setProductActive(id, false)`.
- [ ] **Step 6:** Run `npm run test:web`. Expected: all pass. Commit.
