# Design rules

How every module in the hub should look, move and behave, and how to get there. These rules were pulled out of the nutrition redesign (December 2026). Its design doc and clickable demo are the worked example: [design](superpowers/specs/2026-12-12-nutrition-redesign-design.md), [demo](superpowers/specs/2026-12-14-nutrition-redesign-demo.html).

Marks: **(decided)** means Amir said it. **(call)** means Claude proposed it and Amir didn't object; it can change without asking him. A module's own design doc can override a rule, but it has to say so and say why.

Read this before brainstorming a module's screens, and again before reviewing them.

---

## 1. Process

1. **Start from the brief's question.** Every screen answers the module's question from its brief ("is my cut on track, and if not, what's the one thing to change?"). An element that doesn't help answer it goes. **(decided)**
2. **Show, don't describe.** Pick directions from side-by-side mockups in the brainstorming visual companion, then react to a **clickable demo**: a single HTML file with every screen live. Amir decides better from something he can touch than from text. **(decided)**
3. **The demo carries a scenario picker.** It covers every state from section 8 (on track, off track, first run, not enough data, …), plus a reduced-motion switch. It also takes `?scn=<name>` in the URL so screenshots can be scripted. Save it next to the design doc as `…-demo.html`. It's the visual target for the build. **(call)**
4. **Check the demo headlessly before showing it.** Render every scenario in headless Chromium, look at the screenshots, and fix overlaps and clipping first. Text inside rings and tiles overflows more often than you'd expect. **(call)**
5. **Abstract questions get a concrete example.** Say "you go orange the morning after a salty dinner", not "a threshold on the tick". **(decided: Amir asked for this)**
6. **Mark who decided what.** The design doc marks each line (decided) or (call), runs the builder check, and gets approval before any build. **(decided)**
7. **Build, then let Amir try it, then test.** Plans have three phases: build with no tests, stop for Amir to use it on his phone and laptop, then tests only when he asks. **(decided)**

## 2. Information design

1. **Answer first, at a glance.** The top of the main screen answers the question **with a shape before any text**: a ring, a bar, a grid. Numbers sit under it and back it up. Reading should be optional. **(decided: "One glance")**
2. **One hero per screen.** Each tab has one big element (Today's budget ring, Progress's goal ring). Everything else is smaller tiles under it. **(decided)**
3. **The plan and the actual share one picture.** Where there's a target path, draw it in the same visual as the actual: a tick on the ring and a band on the chart. Being behind then shows as a visible gap, not a number you have to compare. **(decided)**
4. **Wire views together.** When two visuals show the same thing at different scales, interacting with one moves the other. In nutrition, dragging across the chart moves the ring to that day, and letting go springs back. Tapping a summary tile jumps to its detail. **(decided)**
5. **Show uncertainty honestly.** Estimates are ranges. Draw the sure part solid and the uncertain part pale, and write `~` and `±` in the numbers ("840 kcal left · ±120"). Never show a made-up number as if it were exact. **(decided)**
6. **Unknown counts as nothing and is labelled.** Anything waiting for data, like a meal without numbers, adds nothing to totals. It's marked with a dashed outline and a short label next to the visual, not inside it ("1 meal to estimate · not counted yet"). **(decided)**
7. **Estimate vs. confirmed is shown by shape.** Dashed = estimated by the system; solid = confirmed by Amir. A confirmation always wins over the estimate. Tapping the confirmation again goes back to the estimate. **(decided)**
8. **Colour plus shape, never colour alone.** Every status that has a colour also has a shape or label (dashed/solid, a word, an icon). **(call)**
9. **A warning colour only with a fix.** Warning colour (orange) appears only when there's a concrete thing to do, and one rule turns on every orange element of that screen together, along with the card that names the fix. Smaller drift shows as the gap from rule 3, in normal colours. **(decided)**
10. **Make warning thresholds slow and adjustable.** A warning needs the condition to hold over time (nutrition: 2 consecutive weeks), so normal day-to-day noise can't make it flicker. The threshold is a **target Amir can edit** (in the module's Plan tab and by chat), not a constant in code. Check both directions when both matter: too slow and too fast. **(decided)**
11. **Hints, not autopilot.** The system suggests ("budget probably ~350 kcal too high") but never changes a target by itself. **(decided, from the nutrition brief)**

## 3. Editing and input

1. **Fix things where you see them.** No separate "Edit" tab for data. Tap a row to edit it, tap a tag to change it. **(decided)**
2. **Rare settings get one place.** Targets, lists (products, skills, songs), settings and account go together in one settings-style tab or sheet, grouped like iOS Settings. Nutrition calls it **Plan**. **(decided: a third tab)**
3. **Past items open as the full view, never a popup.** Opening an old day shows that day exactly as today looks, still editable, with the same layout. **(decided)**
4. **Quick edits can slide through history in place.** When you often correct recent past items (like tagging days), the tile that edits them gets its own ‹ › and swipe to step back through a short window (14 days). The rest of the screen stays where it is, and the strip above outlines which item the tile is on. **(decided)**
5. **Undo, not "are you sure?".** Deletes happen at once and show **Undo** for about 5 seconds. No confirmation dialogs. **(decided)**
6. **The screen updates as soon as you save.** After a save, the visuals move immediately by the change's own numbers, then the real numbers from the database replace them. If the save fails, everything returns to the database's numbers and an error shows. **(call)**
7. **Chat comes first; the app also works on its own.** Most logging happens in Claude chat, but every log action also works in the app. Things that need Claude's judgement (estimates) can be saved incomplete in the app, and Claude fills them in next chat. The connector's status line says what's waiting ("1 meal to estimate"). The app never calls the Claude API: there's no paid key. **(decided)**
8. **Define what happens with partial input.** Every form decides what to do with half-filled fields: use defaults, swap reversed ranges, refuse with a one-line reason. Write these rules in the design doc. **(call)**
9. **Things added after the fact are labelled** ("added later"). **(call)**

## 4. Navigation and layout

1. **Three or four tabs per module, at most.** The main screen comes first. The settings tab (rule 3.2) comes last. **(call)**
2. **Every place has a URL** (`/<module>/day/2026-12-10`), so reloading, the back gesture and saved links all work. Old URLs redirect to their new place. **(call)**
3. **Tapping the active tab again returns home** (to today, or back to the top). **(decided)**
4. **Movement matches position.** Earlier items come in from the left and later ones from the right, everywhere: the day strip, swipes, the tag tile. **(decided)**
5. **One horizontal gesture per area.** If a row swipes left to delete, the page around it can't also swipe left to change days. Give each horizontal gesture its own zone (nutrition: only the ring area changes days). **(call)**
6. **Laptop layout from 900 px wide: show two answers side by side.** Put the module's two main tabs next to each other (nutrition: today on the left in a 400 px column, the trend on the right), drop the tab bar, and open the settings tab as a sheet from a gear. Below 900 px, use the phone layout. **(decided)**
7. **Phone first.** The iPhone home-screen app is the main target: respect safe areas, use touch targets of at least 44 px, and don't let the whole page bounce while dragging. **(call)**

## 5. Look

**(call)** unless marked. Exact values come from the nutrition demo.

1. **iOS-native dark:** system font (`-apple-system`), **true black** background `#000`, tiles `#1C1C1E` with 22 px corners, sheets with 40 px corners. Dark only.
2. **Materials:** the tab bar, sheets and toasts are translucent (`backdrop-filter: blur(24px) saturate(180%)`, about `rgba(22,22,24,.72)`). With reduced transparency they become solid `#1C1C1E`.
3. **Colours with fixed meanings across modules:**
   - Green `#30D158`: accent, good, on track, primary buttons.
   - Orange `#FF9F0A`: off track, warning, waiting for data.
   - Red `#FF453A`: destructive actions only.
   - Cyan `#64D2FF`: secondary measure (protein, the weight line).
   - Secondary text: `rgba(235,235,245,.6)`.

   A module may give cyan a different meaning but keeps green, orange and red as they are.
4. **Type scale:**

   | Element | Size and weight |
   |---|---|
   | Page title | 34/41 bold, −0.022em |
   | Hero number | 46–50 semibold, −0.04em |
   | Section | 20/25 bold |
   | Stat | 22–26 semibold |
   | Body | 15 |
   | Small | 13/18 |
   | Kicker | 13 uppercase semibold, +0.02em, secondary colour |

   Numbers use `tabular-nums`.
5. **Each page header** has a kicker line (a date, "THE CUT · WEEK 4") over the large title.
6. **Restraint:** no gradients, shadows only on floating things (sheets, toasts), no decorative icons. Rings and charts carry the colour.

## 6. Motion

**(call, from the apple-design skill)** These are the rules behind "feels like an Apple app". **(decided: that's the goal)**

1. **Springs, not timed curves.** Critically damped by default (Motion: `{ type: 'spring', bounce: 0, visualDuration: 0.35 }`). A little bounce only after a flick (release speed above 300 px/s).
2. **Gestures follow the finger 1:1, can be interrupted mid-animation, and pass their release velocity to the spring.**
3. **Flicks carry momentum.** Project the release velocity (`v/1000 × 0.998/(1−0.998)`) to decide where to land: close or open, next page or stay.
4. **Edges rubber-band** where you can't go further (no future days, start of history).
5. **Feedback on press, not release.** Press shrinks to 0.96, and a status dot pops when tapped.
6. **Sheets:** they rise with a spring and drag down to dismiss. The app behind them shrinks slightly, and the dim layer behind them goes to 0.45.
7. **Everything is driven by values.** Rings fill and refill from springs when data changes, switching between "Last 4 weeks" and "To goal" zooms both chart axes with one spring, and new rows grow into place.
8. **Reduced motion:** springs jump to their end, nothing shrinks behind sheets, and slides become cross-fades.
9. **The shared kit holds the motion.** Sheet, swipe-to-delete row, pager, toast, segmented control and arc ring live in `web/src/ui/motion/`, built with the Motion library during the nutrition redesign. Modules reuse them instead of building their own.

## 7. Charts

1. **Hand-drawn SVG, no charting library.** Charts need per-frame control for scrubbing and zooming, which libraries fight. This replaces "one charting library" in [working-on-a-module.md](working-on-a-module.md). **(decided, via the nutrition build approach)**
2. **Show what's needed:** raw points faint, the smoothed line bold, the plan as a band, the goal as a dashed line, the projection dashed with its date. Two y-axis labels on the right. **(call)**
3. **Every chart can be scrubbed by dragging,** and scrubbing moves the screen's main visual to match (rule 2.4). **(decided)**
4. **Offer a zoom-out view** when the question is about getting somewhere ("To goal"). **(decided)**

## 8. States every screen must design for

Before a design doc is approved, each screen must say what it shows for:

1. **First run:** nothing set up. One line ("Set your goal to start") with a button to the settings tab. What can already work without setup still works.
2. **Not enough data yet:** say how much is missing ("Need 7 weigh-ins · 3 so far"), never a blank or a wrong number.
3. **No trend or going the wrong way:** no made-up date ("Not trending down yet").
4. **Off track,** in both directions where both matter (rule 2.10).
5. **Waiting for something** (Claude's estimate, a sync): dashed, labelled, counted as nothing (rule 2.6).
6. **A failed write** (rule 3.6).
7. **Around midnight in Amir's timezone:** "today" comes from the server (`core.local_today`), never the browser clock.
8. **Reduced motion and reduced transparency.**
9. **Laptop width** (rule 4.6).

## 9. Words

1. **Short, plain, specific.** Use the brief's own wording for anything it already names.
2. **Say what to do, not just what's wrong** ("54 g protein to go", "budget probably ~350 kcal too high").
3. **Units and estimate marks every time:** `kg`, `kcal`, `g`, `~` for estimates, `±` for ranges.
4. **Copy is fixed in the design doc.** The plan copies it word for word into its Global Constraints, so the build can't drift.

## 10. Data rules for screens

1. **The views are the single source.** Screens never recompute KPIs, apart from two allowed exceptions: the instant on-screen update after a save (rule 3.6), and reading past rows to show a scrubbed day.
2. **A past item uses its own values:** a past day uses that day's budget, not today's, so changing a target never repaints history.
3. **New values apply from today** (`valid_from` = local today). Plan screens say so under the targets.

---

## Using this for a module redesign

1. Reread the module brief's question. List which rules in sections 2–4 the current screens break.
2. Brainstorm with the visual companion: 2–3 directions per main screen, then a clickable demo with a scenario picker (section 1).
3. Go through section 8 with each screen in the demo.
4. Write the design doc: list each place it departs from these rules, with the reason.
5. Plan it: reuse `web/src/ui/motion/`, put the exact copy and colours in Global Constraints, and keep tests last.
