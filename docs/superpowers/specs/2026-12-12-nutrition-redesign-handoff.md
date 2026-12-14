# Nutrition web app redesign: brainstorm handoff

Status: done. Brainstorm finished 2026-12-14; the approved design is [2026-12-12-nutrition-redesign-design.md](2026-12-12-nutrition-redesign-design.md) and the reference demo is [2026-12-14-nutrition-redesign-demo.html](2026-12-14-nutrition-redesign-demo.html).
Scope: the nutrition module's web app only (Today and Progress). A hub-wide "today" screen gathering every module is out of scope for now (Amir: "irrelevant for now, there will be in future").

## How to resume

1. Open the final prototype in a browser: [2026-12-12-nutrition-redesign-prototype.html](2026-12-12-nutrition-redesign-prototype.html). It's self-contained: two live phones (Progress and Today), with **Behind pace** and **Reduced motion** switches at the top.
2. The earlier companion screens (options Amir chose from) are local only, in `.superpowers/brainstorm/372208-1797086511/content/` (gitignored): `today-directions.html`, `progress-directions.html`, `nutrition-integrated*.html`. To show screens again, restart the brainstorming visual companion with `--project-dir /workspace/hub`.
3. Continue with the **Next steps** below, using `superpowers:brainstorming` and `apple-design`.

## Why

The v1 app works but looks flat and static ([today's Today screen](../../../web/src/modules/nutrition/Today.tsx)). Amir wants to see what the UI and UX could be with more design effort, using Apple's approach: fluid, interruptible motion, materials, typography. The brief's question still drives everything: *is my cut on track, and if not, what's the one thing to change?*

## What's decided (by Amir)

- **Today = "One glance"** (picked over "Answer first" and "Day by day"). A big ring answers "how much room is left?" before any text:
  - Outer ring = budget: solid = definitely eaten (low end of the estimates), pale = estimate uncertainty (up to the high end), empty = room left. Center: "840 kcal left · ±120".
  - Inner ring = protein. Tapping the ring switches the center to "54 g protein to go".
  - Under the ring: Eaten (~1,160 / 2,000) and Protein (96 / 150 g).
- **Progress = goal ring + B's "To goal" chart** ("goal ring is king, but I LOVE the To goal view").
  - Goal ring fills from cut-start weight to goal (e.g. 84.5 → 76). A white tick marks where the plan says you should be, so falling behind shows as a gap. Center: 7-day average and "% of the way to 76".
  - Rate tile and Goal tile ("~11 wks, around Feb 27"). Tapping the Goal tile scrolls to the chart and switches it to To goal.
  - Chart: weigh-in dots, 7-day avg line, plan drawn as a **band** (±0.25 kg), a **Last 4 weeks / To goal** segmented control. To goal zooms out (one spring drives both axes) to show the dashed projection at the current pace, the goal line and the ETA date.
  - **Wired together**: dragging across the chart moves the ring (and plan tick) to that day; letting go springs back to today.
  - Behind pace: ring arc and rate turn orange, the line leaves the band, and a card says "Budget probably ~350 kcal too high", using the brief's existing wording and rule.
- **Food log on Today** ("most logging is from Claude chat but I do want to be able to use the app too"):
  - A list of entries. A **+** opens a sheet: product rows with −/+ counters (exact nutrition), or "describe a meal" (text + kcal from–to + protein).
  - Tap a row to edit (products: count; meals: text and numbers), with Save and Delete.
  - Swipe left to reveal Delete; a long swipe deletes. Every delete shows **Undo**.
  - The rings and totals update live.
- **Past days open as a full day view** (not a pop-up): "when I click on an old day it should not open popup for rating it, but go back there, show me the daily view as is (including meal logging)".
  - Same layout as Today: the day's ring, totals, food log (editable, + adds "added later" entries).
  - Week strip at the top is the day picker. Earlier days slide in from the left, later from the right. A **Today** button next to the title, or tapping the Today tab again, returns to today.
- **Tag-the-day tile on every day, today included**: Deficit / Even / Surplus. A dashed outline = the estimate from the food; solid = Amir's tag; tapping the tag again goes back to the estimate. The estimate follows the food, and a tag always wins (matches the brief).

## Calls Claude made that Amir didn't object to (can change)

- The **Edit tab goes**. Fixing happens where you see it (food rows, day tags). Editing targets (goal, rate, budget, protein) still needs a home: proposed a gear on Progress; **not designed yet**.
- The separate "2 days to confirm" warning card is dropped on Today; dashed rings and the tag tile carry that. Progress keeps the behind-pace card.
- Look: iOS-native dark (system font, true black, #1C1C1E tiles, translucent tab bar and sheets), green #30D158 accent, orange #FF9F0A for surplus/behind, cyan #64D2FF for protein and the weight line. Status is shown by shape too (solid vs dashed), not by colour alone.
- Motion rules (from the apple-design skill):
  - Critically damped springs (damping 1.0) by default; damping ~0.8 only after a flick.
  - Every gesture tracks 1:1, is interruptible, and hands its release velocity to the spring.
  - Flicks project momentum to choose where to land; edges rubber-band.
  - Feedback appears on press, not on release.
  - Reduced motion: springs jump to their end values and the app doesn't recede behind sheets. Reduced transparency: materials go solid.
- The provisional-day rule used in the prototype: midpoint ≤ budget − 100 → deficit; within ±100 → even; > budget + 100 → surplus (same as the brief).

## Open questions (Amir's to answer)

1. **How should an app-logged meal get its estimate?** Asked, not yet answered. Options:
   - **(a)** Type the kcal range yourself.
   - **(b)** Save it as "to estimate" and have Claude fill it in on the next chat (needs a new connector tool).
   - **(c)** The app calls the Claude API on save (needs a paid API key; Amir is on Claude Pro, which doesn't include API access).

   Claude's pick: (a) + (b). The prototype does that today.
2. Where target editing lives once the Edit tab is gone (proposed: gear on Progress). Not discussed yet.

## Next steps

1. Get an answer to the estimate question.
2. Settle target editing (show options in the companion if it's visual).
3. Cover any states not prototyped yet:
   - first run (no targets, no weigh-ins)
   - fewer than 7 weigh-ins (no rate yet)
   - "not losing"
   - laptop width
4. Lay out the build approaches in a message of their own and have Amir pick. Likely candidates for the motion layer:
   - a small hand-rolled spring/gesture hook (the prototype's ~40-line spring)
   - a library such as Motion

   Recharts stays or goes depending on the To goal zoom and scrub.
5. Write the design doc at `docs/superpowers/specs/2026-12-12-nutrition-redesign-design.md`. It's a project-sized change, so run the builder check before handing it over.
6. After Amir approves: `superpowers:writing-plans`. Per Amir's standing preference, tests go in a final phase that he triggers, after he has eyeballed the build.

## Related

- Brief and rules: [docs/modules/nutrition.md](../../modules/nutrition.md)
- First (superseded) Apple-style mockup, before the brainstorm: claude.ai artifact "Hub redesign — Apple-style prototype" (https://claude.ai/artifact/C1QapDa7mwALozrDfwN5gP)
