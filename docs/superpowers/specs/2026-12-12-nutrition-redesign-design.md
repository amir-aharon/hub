# Nutrition web app redesign: design

Status: approved by Amir, 2026-12-14.
Builds on: [the brief](../../modules/nutrition.md) (rules, data, connector) and [the brainstorm handoff](2026-12-12-nutrition-redesign-handoff.md).
Reference demo: [2026-12-14-nutrition-redesign-demo.html](2026-12-14-nutrition-redesign-demo.html) (every screen and state in this doc; it supersedes the 2026-12-12 prototype). Its layout, wording, colours and motion are the target. Where this doc and the prototype disagree, this doc wins.

Marks: **(decided)** means Amir chose it. **(call)** means Claude proposed it and Amir didn't object; it can change without asking him.

## Why

v1 works but looks flat and static. Amir wants an app that feels like an Apple app: fluid, interruptible motion, materials, strong typography. The question the app answers stays the brief's: *is my cut on track, and if not, what's the one thing to change?* Most logging still happens in Claude chat. The app must also be good enough to log in directly.

## Goals

- **Today** answers "how much room is left today?" in one glance, before any text has to be read.
- **Progress** answers "am I on track for the goal, and when do I get there?"
- Food can be logged, edited and deleted in the app, for today and for past days.
- Motion follows the apple-design rules (below) everywhere: on an iPhone it should feel native.

## Non-goals

- A hub-wide "today" screen gathering every module. **(decided)** Later, not now.
- Changes to the rules in the brief (provisional status, rate, ETA). The redesign only shows them differently. The one rule that changes is the budget check (see "Off pace").
- Calling the Claude API from the app. **(decided)** Amir is on Claude Pro, with no API key.
- Light mode. **(call)** Dark only, as in the prototype.

## Anti-goals (this would be a failure even if it works)

- Motion that looks nice but lags behind your finger, can't be interrupted, or ignores reduced motion.
- Status shown by colour alone. Solid vs dashed carries it too.
- Numbers on the ring that the app made up (see "meals to estimate").
- A screen that recomputes the KPIs. The views stay the single source (brief: "Nothing recomputes KPIs"). Two exceptions:
  - The Progress scrub only *reads* past rows from the views.
  - **(call)** After an add, edit, delete or undo, the app adjusts the day's ring and totals itself by that entry's numbers, so they move at once. Then it reloads the views, which replace the local numbers. The day's status (provisional, tag) waits for the views.

## Approaches

The chart has to be hand-drawn SVG in every option. The To goal zoom moves both axes with one spring, and dragging across the chart moves the ring every frame. Recharts runs its own animations and redraws on every change, so it would fight both. **Recharts is removed.**

- **A. Hand-rolled springs and gestures.** Port the prototype's ~40-line spring and write our own hooks for drag, swipe, sheets and paging. No dependency and full control, but four kinds of gesture is a lot of fiddly code to own (pointer capture, scroll vs. drag, iOS Safari).
- **B. Motion (`motion` package) for springs and gestures; the chart drawn by hand. (picked by Amir)** Motion handles drag with release velocity, springs, enter/exit transitions and reduced motion. Its gesture handling is well tested on iOS Safari. Cost: about 35 KB and a drag model that's a little less flexible, so swipe-to-delete needs custom threshold logic on top.
- **C. Keep Recharts and add Motion.** Rejected: the zoom and scrub would be compromised.

Why B: the prototype proved the motion rules work. What's left is gesture plumbing, and Motion has already debugged that. The chart, where the interesting motion is, stays fully ours.

## Structure

Three tabs: **Today · Progress · Plan**. **(decided)** The Edit tab goes. Its contents move:

| Was on Edit | Moves to |
| --- | --- |
| Days (tags) | the tag tile on each day view |
| Food (last 14 days) | the food log on each day view |
| Products | Plan › Products (also reachable from the + sheet) |
| Targets | Plan › Targets |
| Settings (cut start, timezone) | Plan › Plan settings |
| Account, Sign out | Plan, at the bottom |

Routes: `/` Today, `/day/:date` a past day, `/progress`, `/plan`. **(call)** A past day has its own URL, so reloading or the back gesture keeps you there.

### Laptop width **(decided: side by side)**

At ≥ 900 px wide **(call)**: Today (or the day being viewed) in a phone-width column on the left, and Progress filling the rest. Plan opens as a sheet on top; a gear button in the Progress header opens it. The tab bar is hidden. Below that width, the phone layout with tabs.

## Today and past days

**(decided)** "One glance": a large double ring.

- **Outer ring = kcal against the budget.** Solid = definitely eaten (sum of the low ends). Pale = estimate uncertainty (up to the sum of the high ends). Empty = room left. Center: "840 kcal left · ±120".
- **Inner ring = protein** against the target. Tapping the ring switches the center to "54 g protein to go"; tapping again switches back.
- Under the ring: **Eaten** (~1,160 / 2,000) and **Protein** (96 / 150 g).
- **Tag-the-day tile**, on every day including today: Deficit · Even · Surplus. A dashed outline marks the provisional status from the food; a solid fill marks Amir's tag. Tapping a status sets the tag. Tapping the tagged status again clears it, back to the provisional status. A tag always wins (brief).
  - **The tile slides on its own (decided).** Amir can tag past days without leaving today: swipe the tile right (or tap ‹) for the day before, left (or ›) to come back. Only the tile moves; the ring, totals and food log stay on the day being viewed. It rubber-bands at today. Opening a past day (week strip or ring swipe) resets the tile to that day.
  - **(call)** The tile's header shows which day it's on ("Yesterday · Fri, Dec 11"), and the week strip outlines that day in green while it differs from the day being viewed. The strip's mini rings are where past tags are *seen*: solid = tagged, dashed = estimate.
  - **(call)** On today, the note lists days with an estimate but no tag ("Thursday and Friday aren't tagged yet. Slide back to tag.").
  - **(call)** How far back it goes: 14 days, the same window v1's Edit tab used for days. Further back, open the day itself.
- **Food log**: one row per entry (description, kcal or range, protein).
  - **+** opens a sheet with two parts:
    - Product rows with −/+ counters (exact nutrition).
    - "Describe a meal": text, kcal from–to and protein, with the numbers optional (see "Meals to estimate").
    - An **Edit** link in the sheet's header opens Plan › Products.
  - Tap a row to edit it: count for products; text and numbers for meals. Save and Delete.
  - Swipe left to reveal Delete; a long swipe deletes. Every delete shows **Undo** for about 5 s **(call)**.
  - The rings and totals update live.

**Past days (decided):** same layout as Today, for that date. Entries added afterwards are marked "added later" (logged_at after the end of eaten_on). **(call)**

- The **week strip** at the top picks the day. An earlier day slides in from the left, a later day from the right.
- A **Today** button next to the title, or tapping the Today tab again, returns to today.
- Swiping the ring area (the ring and the totals under it) sideways also moves day by day. **(call)** It rubber-bands at today, because there's no future. Only the ring area responds, because swiping left on a food row already means delete.

### Meals to estimate **(decided: a + b)**

When a meal is described in the app, the kcal and protein fields are optional:

- Filled in: saved as a normal estimate (`kind = 'estimate'`).
- Left blank: saved as `kind = 'pending'` with no numbers. Claude fills it in on the next chat.
- **(call)** A pending meal counts as **nothing** on the rings and totals. Its row shows a dashed "?" instead of numbers, and a dashed orange pill under the ring says "1 meal to estimate · not counted yet". It sits outside the ring because the ring center is too narrow for it. The provisional day status ignores it too, but the tag tile shows "estimate pending".
- Amir can still type the numbers in himself later. That turns the meal into a normal estimate.

## Progress

**(decided)** "Goal ring is king" plus the "To goal" chart.

- **Goal ring** fills from the cut-start weight to the goal (e.g. 84.5 → 76). A white tick marks where the plan says he should be today; falling behind shows as a gap between the arc and the tick. Center: the 7-day average and "% of the way to 76".
- **Rate tile** (observed kg/wk vs target) and **Goal tile** ("~11 wks, around Feb 27"). Tapping the Goal tile scrolls to the chart and switches it to To goal.
- **Chart**: weigh-in dots, the 7-day average line, and the plan drawn as a band (±0.25 kg). A segmented control switches between **Last 4 weeks** and **To goal**.
  - To goal zooms out, with one spring driving both axes. It shows the dashed projection at the current pace, the goal line and the ETA date.
  - **Scrub:** dragging across the chart moves the ring and the plan tick to that day. Letting go springs back to today.
- **Off pace:** the ring arc and the Rate tile turn orange, and a card gives the fix. The line leaving the band is just what the data shows.

### Off pace (changes the brief's budget check) **(decided)**

- **One trigger for everything:** the ring arc, the Rate tile and the card all turn on together, from the same rule. Nothing turns orange earlier.
- **Rule:** the observed rate differs from the target rate by more than the **pace tolerance** for 2 consecutive weeks. It applies in **both directions**:
  - Too slow: "Budget probably ~N kcal too high".
  - Too fast: "Losing faster than planned · budget could be ~N kcal higher".
  - N = |target rate − observed rate| × 7700 / 7, rounded to 50 (the brief's formula).
- **Pace tolerance** is a new target, `pace_tolerance_kg_per_week` in `core.targets`. It is versioned with `valid_from` like the others and starts at **0.25**. This replaces the brief's fixed 0.15.
  - It's editable in Plan › Targets and through the connector's `set_target`.
- Still a hint only (brief): the budget changes only when Amir changes it.
- Smaller slips show only as the gap between the arc and the plan tick, in the normal colour.
- **Builder:** update `nutrition.progress` and `nutrition.warnings` (new migration), the connector's status line, and the Budget check section of [the brief](../../modules/nutrition.md) to match.

### Warnings **(call)**

`nutrition.warnings` is still the source. Progress shows its rows as cards under the tiles: off pace first, then "no weigh-in for N days". Today shows no warning cards. **(decided, from the handoff)** Unconfirmed days are carried by the dashed tag tile instead. The widget is unchanged.

### States not in the prototype **(calls)**

- **First run** (no targets or no weigh-ins): Today and Progress each show one line, "Set your goal to start", which opens Plan. Food can be logged without a budget: the outer ring then shows kcal eaten with no "left" number, and the tag tile has no provisional status.
- **Fewer than 7 weigh-ins in the rate window:** the goal ring and chart work. The Rate and Goal tiles say "Need 7 weigh-ins · 3 so far". To goal shows no projection or ETA.
- **Not losing** (observed rate ≥ 0): the Goal tile says "Not trending down yet" and To goal shows no projection or ETA. The off-pace card shows as usual once its rule fires.
- **No cut start date:** the goal ring can't fill, so it shows the same "Set your goal to start" prompt.

## Plan **(decided: a third tab)**

A grouped list, iOS Settings style:

1. **Targets**: goal, rate, daily budget, protein, pace tolerance. Tap a row to edit it in a sheet. A new value applies from today (`valid_from` = local today), as in v1.
2. **Products**: the list (name, kcal · protein per serving). Tap to edit (name, aliases, kcal, protein). Swipe to deactivate. "Add product" at the end.
3. **Plan settings**: cut start date, timezone.
4. **Account** (the existing Account screen) and **Sign out**.

## Look **(calls, from the prototype)**

- iOS-native dark: system font, true black background, #1C1C1E tiles, translucent tab bar and sheets (backdrop blur).
- Green #30D158 is the accent. Orange #FF9F0A marks surplus and behind pace. Cyan #64D2FF marks protein and the weight line.
- Shape carries status too (solid vs dashed), not colour alone.
- Reduced transparency: materials go solid.

## Motion **(calls, from the apple-design skill)**

- Critically damped springs by default (Motion `type: 'spring', bounce: 0`). A little bounce (damping ~0.8) only after a flick.
- Every gesture tracks the finger 1:1, can be interrupted mid-animation, and hands its release velocity to the spring.
- Flicks project momentum to choose where to land. Edges rubber-band.
- Feedback appears on press, not on release.
- Sheets: drag down to dismiss. The app behind recedes slightly while a sheet is open.
- Reduced motion: springs jump to their end values, there's no receding behind sheets, and day changes cross-fade instead of sliding. Use Motion's `MotionConfig reducedMotion="user"` plus checks in the hand-drawn chart.

## Data and connector changes

- **`nutrition.food_entries`**: add `'pending'` to `kind`, and let `kcal_low`, `kcal_high` and `protein_g` be null. A check keeps nulls only on pending rows (pending ⇔ numbers are null). This is a new migration; existing rows are unchanged.
- **Views**: `daily_summary` and `today` treat pending rows as zero and add a `pending_count` per day.
- **Connector**:
  - New tool `list_pending_food()`: returns pending entries (id, eaten_on, description).
  - `update_food_entry` accepts kcal_low/kcal_high/protein on a pending entry and switches it to `estimate`.
  - The status line after every write, and `get_today`, mention "N meals to estimate" when N > 0. The tool descriptions tell Claude to estimate them when it sees that. **(call)** Claude can't act between chats, so this is how a pending meal gets noticed.
- **Web writes** go straight to Supabase from the app as in v1 (own-rows RLS). The app writes food entries, day tags, products, targets and settings.

## Constraints

- React 19, Vite, Tailwind 4, TypeScript, Supabase. Add `motion` and remove `recharts`.
- Installed as an iPhone home-screen PWA. iOS Safari is the main target and must feel right there (safe areas, no rubber-band bounce of the whole page while dragging).
- The existing `src/ui` kit can be reshaped freely. Nothing else in the hub uses the nutrition screens.

## Left to the builder

Component split and file layout under `web/src/modules/nutrition`. How the hand-drawn chart is structured. How to fetch past days, including the scrub's history, from the views. The swipe-to-delete threshold. Sheet implementation details. The exact undo mechanism (delayed delete vs re-insert).

## Testing

Per Amir's standing preference: build first, Amir eyeballs it on his iPhone and laptop, and tests come in a final phase that he triggers. Existing tests for the Edit tab are replaced, not kept.
