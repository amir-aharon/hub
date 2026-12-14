# Nutrition redesign: handoff (2026-12-14)

Status: **design approved, plan written, build not started.** Paused waiting for one answer from Amir (below).

## Where things are

- **Branch:** `nutrition-redesign` (local only, not pushed). It was rebased onto `main` on 2026-12-14, so it includes the drums module. Commits on top of main:
  1. brainstorm handoff and prototype
  2. approved design and demo
  3. implementation plan
- **Approved design:** [../specs/2026-12-12-nutrition-redesign-design.md](../specs/2026-12-12-nutrition-redesign-design.md)
- **Reference demo** (every screen and state, live): [../specs/2026-12-14-nutrition-redesign-demo.html](../specs/2026-12-14-nutrition-redesign-demo.html). Open it in a browser. The scenario picker at the top switches between on pace, too slow, too fast, not losing, fewer than 7 weigh-ins and first run. Add `?scn=fast` (etc.) to the URL to open straight into a scenario.
- **Plan:** [2026-12-14-nutrition-redesign.md](2026-12-14-nutrition-redesign.md)
  - Phase 1: 10 build tasks, no tests, then stop for Amir to try it.
  - Phase 2: deploy, only when Amir says.
  - Phase 3: tests, only when Amir asks.
- **Older brainstorm handoff** (history only, marked done): [../specs/2026-12-12-nutrition-redesign-handoff.md](../specs/2026-12-12-nutrition-redesign-handoff.md)

## Update 2026-12-14 (later the same day)

The branch was rebased onto `drums-mcp` (drums v1.1 chat tools: live in production, not yet merged). Our migration is renumbered to `20261214000012`, because `…000011` is the drums one already applied in production. Never deploy `mcp` from a branch without the drums tools. Merge order: drums-mcp first. The plan's Global Constraints and Task 11 Step 0 say this.

## The one open question

**Which way to build Phase 1?** Asked, not yet answered.

- **Subagent-driven** (Claude's recommendation): a fresh agent builds each task and a fresh reviewer checks it. Why: Tasks 6–10 all depend on the motion kit and data layer from Tasks 4–5, so per-task review catches interface mistakes early. Use `superpowers:subagent-driven-development`.
- **Native:** Claude builds all 10 tasks in the session, then one reviewer checks the whole branch. Use `superpowers:executing-plans`.

Amir was also asked whether the plan "captures what he wants". No objections so far.

## How to resume

1. `git checkout nutrition-redesign`. Run `git log --oneline main..` and expect the 3 commits above plus this handoff (4 in all). If `main` has moved, rebase again: the branch only touches docs so far.
2. Ask Amir the open question (one line, with the recommendation), then invoke the matching skill on the plan.
3. Before Task 1, check the local stack: `npm run db:start`, `npx supabase db reset`, `npm run web:dev`.

## Decisions made in the 2026-12-14 session (all in the design doc)

- **Meals in the app:** kcal and protein fields are optional. Left blank, the meal saves as `kind = 'pending'` and counts as **nothing** on the ring. A dashed orange pill **under** the ring (not inside it: too narrow) says "1 meal to estimate · not counted yet". Claude estimates pending meals via a new connector tool `list_pending_food`, and the status line mentions them.
- **Edit tab is replaced by a third tab, Plan** (Amir picked it over a gear on Progress). It holds targets, products, cut start, timezone, account and sign out.
- **Laptop (≥ 900 px):** Today on the left, Progress on the right, Plan as a sheet from a gear (Amir's pick).
- **Build approach:** the Motion library for springs and gestures, with a hand-drawn SVG chart. Recharts is removed (it's used only by nutrition Progress).
- **Off pace (changes the brief's rule):** one trigger turns the ring, the Rate tile and the card orange together. It fires when the weekly rate is more than the **pace tolerance** off the plan, **in either direction**, for 2 consecutive weeks. The tolerance is a new target, `pace_tolerance_kg_per_week`, default **0.25**, editable in Plan and by chat.
  - Too slow: "Budget probably ~N kcal too high".
  - Too fast: "Losing faster than planned · budget could be ~N kcal higher".
- **Tag tile slides on its own** (Amir asked): swipe it or tap ‹ › to tag the last 14 days without leaving today. The week strip outlines the tile's day.
- **Swiping between days:** only the ring area responds, because swiping a food row left already means delete.
- **Claude's calls:**
  - The ring moves as soon as you save, before the views reload.
  - Warning cards show on Progress only.
  - First run, fewer than 7 weigh-ins and "not losing" are handled as in the demo.
  - Dark mode only.
  - The shared header and tab bar get the new look in both modules.

## Things to know

- Amir's working style: he reacts best to clickable demos. When a question is abstract, explain it with a concrete example (he asked for that once this session). Tests always go last ([[tests-last-in-plans]] in memory).
- The brainstorm companion server (`.superpowers/brainstorm/2160912-1797231015`, gitignored) stops by itself after 4 h idle. The demo file in specs doesn't need it.
- Headless screenshots work offline with `~/.cache/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-linux64/chrome-headless-shell --no-sandbox --screenshot=… --window-size=1240,1000 --virtual-time-budget=4000 file://…`. That's how the demo was checked. There's no Playwright npm package.
- Offline caveat: Phase 1 Task 3 needs `npm install motion`, which needs internet. Tasks 1–2 (SQL and connector) and the local Supabase stack work offline only if the Docker images are already pulled.
