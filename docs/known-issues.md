# Known issues

Small issues found by code review that were left for later. None of them blocks
normal use. Delete an item when it's fixed. Last checked 2026-12-15.

## Nutrition

### Behaviour
- **Retry with a changed count adds a product twice.** After an add that half failed,
  if you change a product's count before tapping Retry, that product is added again.
  (Retry otherwise sends only what is missing.)
- **"losing 1.0/wk" for 0.95.** The off-pace warning (`pace_ahead`) formats the rate
  with one decimal (`to_char`), so 0.95 kg/wk reads 1.0. Two decimals needs a migration.
- **Pace edge uses an unrounded rate.** `rate_prev` in the progress view is not rounded,
  so a rate a hair over the tolerance can flip slow/fast. Round it to 3 decimals.
- **Up to 60 s of "yesterday" after midnight.** `useLocalToday` refreshes on focus and
  every 60 s, so an open page can show the old day for up to a minute.
- **Pending-meal update race.** `update_food_entry` looks a pending meal up, then
  updates it, without `.eq('kind', 'pending')` on the update.
- **Estimate low > high not checked on a partial edit.** Changing only `kcal_low` on an
  estimate isn't checked against the stored `kcal_high` (dates from before the redesign).
- **No weigh-in yet shows "Set your goal"** on Progress, even when a goal is set.
- **"plan ~N" is worked out in the browser,** not by the view (breaks "views are the
  single KPI source").

### Laptop layout (900 px and wider)
- **Text selection in a sheet can stick.** Dragging a sheet and releasing the mouse
  outside it leaves the text unselectable until the next click.
- **The gear on a past day jumps the day column back to today.**
- **Reduced motion is not tested in the laptop layout** (no jsdom test for the wide layout).

### Accessibility
- **Swipe-to-delete, the sheets and the weight chart's scrubbing need a mouse or finger:**
  swipe-to-delete has no keyboard path, sheets don't trap focus, and the chart scrub has
  no keyboard control.
- **The toast's Undo disappears while the toast animates out.**

### Code
- **The "differs from the plan" outline check is written twice,** in `DayView` and `WeekStrip`.

## Drums

- **Today's cards grow 5 px in months that need 6 rows** (`MonthCal` `fixedRows` is unused).
- **An active skill with no steps has a shorter card** (no step bar).
- **A failed load of the open cycle looks like first use** on Today and Review. The
  database still refuses a wrong start.
- **Very long words overflow** sheet rows and clip on cards (no `overflow-wrap: anywhere`).
- **A failed "Pass on" swipe leaves the row hidden** (0 px) until the page reloads.
- **Double tap on "Add" in the explore picker** shows a false "already exists" error
  (no busy guard).
- **One connector instruction reads garbled:** "never ask how long in the user's words".
- **Year month columns are 1 px too narrow at 320 px** (not visible).
- **Back from "All N" keeps the sheet's old scroll position.**

### Tests still to write for the drums redesign
- No tests yet for the redesigned screens.
- Pin the two final-review fixes: the exploring kicker on one line at 320 px, and Year
  with more than 1000 hits (one request per category).
- The first-use path (no open cycle) has never run in a test; the seed always has a cycle.

## Testing notes
- The drums connector tests reload `supabase/seed_drums.sql` before they run, so any
  drums data entered by hand on the local stack is wiped by `npm run test:integration`.
- `set_target` in the connector tests leaves a `pace_tolerance` row in the local
  database (a `db reset` clears it).
