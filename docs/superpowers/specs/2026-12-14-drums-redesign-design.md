# Drums redesign: design

Status: approved by Amir on 2026-12-14 ("approved, build it overnight"). Brainstormed the same evening.

Marks: **(decided)** means Amir said it. **(call)** means Claude proposed it and Amir didn't object, or Claude settled it while writing this doc; it can change without asking him.

Visual targets (open in a browser):

- [2026-12-14-drums-redesign-today.html](2026-12-14-drums-redesign-today.html): Today, the log sheet and the full step list. Tappable. **Approved as "perfect".**
- [2026-12-14-drums-redesign-screens.html](2026-12-14-drums-redesign-screens.html): Skills, the skill editor, Songs, the song editor, Year, and the review's two steps. Still pictures, approved as a set.

Both use the nutrition demo's own CSS. Read [../../design-rules.md](../../design-rules.md) first; this doc lists only where drums follows or departs from it.

---

## 1. Why

The drums module works but "does not look good". This is mostly a UI and UX redesign **(decided)**, in the look of the nutrition redesign, which Amir loved **(decided)**. One behaviour changes: drums stops tracking time **(decided)**.

The module's question stays the same: *am I working on the right few skills, and am I showing up for each of them?* Today answers it with three small month calendars, one per category.

## 2. Goals, non-goals, anti-goals

**Goals**

- Every drums screen looks and moves like nutrition: true black, `#1C1C1E` tiles with 22 px corners, the floating sheet, the segmented control, grouped rows, the green primary button, the translucent tab bar. Reuse `web/src/ui/motion/` **(decided, via the design rules)**.
- Logging a session is: tap the skill's card, check the step, tap **Log practice** **(decided)**.
- No minutes anywhere: screens, chat tools, status line, database **(decided)**.

**Non-goals**

- The practice system's rules (categories, steps, the monthly cycle, exploring, done, songs) don't change.
- The Scriptable widget doesn't change. Its endpoint never used minutes.
- No laptop two-column layout for drums (see §9).

**Anti-goals**

- Custom-drawn controls that don't look like nutrition's. Three hand-rolled log sheets were rejected before one built from the nutrition CSS was accepted.
- "Are you sure?" dialogs (the old screens used `window.confirm`). Use Undo toasts (rule 3.5).

## 3. Approaches considered

1. **Rebuild the drums screens on the nutrition kit (picked).** New screen components in `web/src/modules/drums/`, built from `ui/motion` (Sheet, Segmented, SwipeRow, Toast) and the same Tailwind values nutrition uses. Data layer (`queries.ts`) and the database rules are kept. Why: the look Amir approved *is* that kit, and it's already merged and deployed.
2. **Restyle the existing components in place.** Fewer new files, but the old structure (pill chips, `window.confirm`, inline lists) is what made it look wrong; restyling would keep fighting it.
3. **A shared drums+nutrition component library first.** Cleaner long-term, but delays the visible result for an abstraction nobody asked for. Later, if a third module comes.

## 4. Navigation

- Tabs: **Today · Songs · Year · Skills**, in that order **(decided, in every mockup)**. Skills is last, like Plan in nutrition (rule 4.1).
- Routes: `/drums` (Today), `/drums/songs`, `/drums/year`, `/drums/skills`, `/drums/review`. Unknown paths go to `/drums` **(call)**.
- Tab icons: the nutrition style (28-grid `iconInner`, stroke 2): Today = target rings, Songs = notes, Year = calendar, Skills = three lines **(call, from the mockups)**.
- Tapping the active tab again scrolls to the top (rule 4.3) **(call)**. Skip it if the shell doesn't already support it.

## 5. Colours

- **Category colours (decided):** Technique green `#30D158`, Coordination cyan `#64D2FF`, Time & feel purple `#BF5AF2`.
- **Departure from rule 5.3:** in drums, green also names a category. Green buttons and links (primary button, "All 11", "Skill", the tab bar's active tint) stay green as in nutrition, since they're unambiguous by shape **(call)**.
- Orange: unused in drums. The review banner is a normal tile with a green pill: it's an invitation, not a warning **(call)**.
- Red `#FF453A`: Delete only.

## 6. Screens

### 6.1 Today **(decided, see the Today mockup)**

```
MONDAY, DEC 14
Drums
┌──────────────────────────────────────┐
│ TECHNIQUE (green)            ▪▪▪▪▪▪▪ │
│ Singles : 16ths / 16th       ▪▪▪▪▪▪▪ │  small month calendar
│ Triplets Switch              ▪▪▫…    │  in the category colour
│ Step 4 of 10 · 108 flat              │
│ ━━ ━━ ━━ ━━ ── ── ── ── ── ──         │  step bar, full width
└──────────────────────────────────────┘
(Coordination, Time & feel: same)
Recent
│ ● Ride Bell &-a-1                  › │
│   Today · step 3 · 1-3 easy, 4 needs │
```

- Header: kicker = the local date ("MONDAY, DEC 14", from `core.local_today`), title **Drums**.
- **One card per active skill**, grouped in category order (Technique, Coordination, Time & feel). A category with two active skills shows two cards **(call)**.
- Card layout: left = kicker (category name, in its colour, uppercase 13 px semibold) · skill name · grey line; right = the month calendar; below, across the card = the step bar.
- **Card text (decided):** skill name 15 px semibold, line-height 20 px (the same size as a Recent row). Name at most 2 lines; grey text 13/18 at most 2 lines, but only 1 when the name takes 2; overflow ends in "…". **Every card is the same height**: the text block is a fixed 78 px (kicker + four 20/18 px lines' worth), so short text leaves blank space below instead of making a shorter card.
- Grey line: `Step N of M · <step title>` where N is the step of the most recent session. No session yet: `Not started · M steps` **(call)**.
- **Calendar:** the current calendar month, 7 columns, weeks starting on the user's `week_starts_on` setting (default Monday) **(call: the mockup used Sunday; follow the setting)**. Cell 11 px, gap 3 px, radius 3.5. Played day = category colour; past day not played = `#2c2c2e`; future day = `#131315`; today has a 1.5 px white outline. A day is "played" for the category if any session in that category was logged that day (`drums.category_days`).
- **Step bar:** one segment per step, gap 3 px, height 5 px. Steps before the current one = colour at 40 % alpha, current = full colour, later = `#38383a`. Not started: all grey.
- **Tap a card → the log sheet** for that skill (§6.2).
- **Done skill, category exploring:** the card keeps its calendar; kicker gets "· exploring", grey line reads `Done · try anything in <Category> until the review`, step bar all at 40 % **(call)**. Tap → log sheet in exploring mode.
- **Done skill, category still locked** (another skill of that category unfinished): grey line `Done Dec 10`, tap opens the skill editor instead of logging **(call)**.
- **Review banner** (when `open_cycle.due`): a tile above the cards: "**December review is open**" + small grey "Close the month and pick January's skills" + green pill **Start review** → `/drums/review` **(call)**.
- **First run** (no open cycle): one tile "**Pick your first skills**", grey "3–4 skills, at least one per category", green pill **Pick skills** → `/drums/review` (rule 8.1). Recent still shows if sessions exist.
- **Recent (decided):** a grouped list of the last 5 sessions, newest first, across all skills: category dot · skill name / `Today · step 3 · <note>` (Yesterday, then `Dec 12`). Exploring session without a step: `Today · no step` **(call)**. Tap → the log sheet in edit mode. No minutes.
- Empty Recent: the section is hidden **(call)**.

### 6.2 The log sheet **(decided, see the Today mockup)**

The nutrition `Sheet` (floating, 40 px corners, drag to dismiss).

- Title row: skill name (22 px bold) and, on the right, a green **Skill** link that opens the skill editor (§6.4) for this skill. "Mark as done" and editing steps live there, not here **(decided)**.
- `STEP` section with **All N** link on the right.
- **Short ladder (decided):** three rows: the step before, the current step, the step after (clamped at the ends; skills with ≤3 steps show all). Each row: number in grey, title (wraps, no truncation), green ✓ on the chosen one. Pre-selected: the last logged step, or step 1 if none **(call)**. Tap a row to choose.
- **All N (decided):** the sheet grows to full height and becomes the whole step list, with a `‹ Back` / **Step** title bar. No inner scrollbar; the list fades at its edges; it opens scrolled to the current step. Tapping a step ticks it and returns to the form ~200 ms later; Back returns unchanged.
- **Date:** segmented `Today · Yesterday · Earlier…`. Earlier shows a native date input below (max = today, no future dates) **(call)**.
- **Note:** one field, placeholder "Note: how did it go?" **(decided)**.
- Button: **Log practice** (primary). Disabled while saving; on success the sheet closes, a toast says "Logged · step 3" **(call)**, and Today reloads.
- **Exploring mode:** above STEP, a `SKILL` section listing the category's backlog and done skills as checkable rows, plus a last row **New skill…** that turns into a name field and an Add button (adds to the backlog, as today). STEP is labelled "optional"; with no step chosen the session saves without one. Until a skill is chosen, STEP is hidden **(call)**.
- **Edit mode** (from Recent or Year): same sheet filled with that session; button **Save**; below it a red-tinted **Delete** (the nutrition `danger` style). Delete closes the sheet and shows "Session deleted" with **Undo** for 5 s (rule 3.5); Undo re-inserts it with the same skill, step, date and note **(call)**.
- **Errors** from the database (e.g. "Step required for an active skill") show in red under the button; the sheet stays open (rule 3.6).
- No minutes field **(decided)**.

### 6.3 Skills

- Header: kicker `3 IN PROGRESS · 5 WAITING` (waiting = backlog count), title **Skills**, round **＋** button on the right (the mockup's `plus`) → new skill.
- `IN PROGRESS` group: active skills (state in_progress, plus done-this-cycle ones) with a filled category dot, name, grey `Step 4 of 10 · month 1` (or `Done Dec 10`), chevron.
- Segmented `Backlog · Done · Passed on`, then that list with **hollow** category dots (a ring) and the pool hints: `6 steps · unblocks Rosanna`, `No steps yet`, `4 steps · back from Oct`, `tried 2× while exploring` (the existing `poolHints`).
- Empty list: grey line "Nothing here yet." (Backlog: "Add skills you want to work on later.") **(call)**.
- No category filter (the old screen had one); the dots carry the category **(call)**.
- Tap → **skill editor** sheet.

### 6.4 Skill editor (sheet)

- Title "Edit skill" or "New skill", a green **Cancel** at the right.
- Name field; category segmented `Technique · Coordination · Time`, disabled with a grey note "Category is fixed once a skill has been in a month." when `in_cycle`.
- `STEPS` with "drag to reorder" on the right: a grouped list, each row = number · editable title · drag handle `≡`. Reorder by dragging the handle (Motion `Reorder`). Remove a step: swipe left (SwipeRow, "Delete") **(call)**. Last row: green **Add step** (adds an empty row and focuses it). The database refuses deleting a step that has sessions; that error shows under the button.
- **Save** (primary). Then, by state, one neutral button:
  - in progress → **Mark as done** (toast "Marked done" + Undo → `undo_done`)
  - done and in the open cycle → **Undo done**
  - backlog → **Pass on** (toast + Undo)
  - passed on → **Restore to backlog**
- No confirm dialogs.

### 6.5 Songs

- Header: kicker `1 READY · 3 BLOCKED`, title **Songs**, **＋**.
- `READY TO PLAY ALONG` and `BLOCKED` groups. Row: title / grey `Artist · needs <not-done skills>` (ready: just the artist), and on the right one dot per linked skill in its category colour: filled = done, ring = not done. A grey legend under the list: "Filled dot: done. Ring: not yet."
- No songs: tile "Add a song and the skills it needs, to see where your skills lead." **(call)**.
- Tap → **song editor** sheet: title field, artist field, `SKILLS IT NEEDS` checklist of the pool (excluding passed-on unless already linked) with category dots and green ✓, **Save**, and **Delete** (danger, Undo toast re-creates it with its skills) **(call)**.

### 6.6 Year

- Header: kicker `2026 · 41 DAYS PLAYED` (days with any session in the window), title **Year**.
- Segmented `Technique · Coordination · Time`. Default: Technique **(call)**.
- A tile with **12 small month calendars**, 3 per row, for the last 12 months ending with the current one (the window `drums.category_days` already covers) **(call: the mockup showed Jan–Dec; a rolling year avoids an empty half-year in January)**. Each: month name (small grey semibold), then the same calendar cells as Today at 9 px, in the chosen category's colour. Today outlined.
- **Tap a day** → a sheet "Monday, Dec 14" listing that day's sessions (all categories) as Recent-style rows; tapping one opens the log sheet in edit mode. No sessions: "Nothing logged this day." **(call)**.
- `MONTHS` grouped list below: one row per cycle, newest first: `December` / `In progress · 3 skills`, or `November` / `✓ RLK basics · → Singles · ↩ Doubles` (the cycle summary). Not tappable **(call)**.

### 6.7 Monthly review (`/drums/review`)

The tab bar stays (the shell shows it on every `/drums/*` path), and a green `‹ Today` link sits above the kicker **(call)**.

- **Step 1 of 2**, kicker `MONTHLY REVIEW · 1 OF 2`, title = the cycle's month. One tile per unfinished skill of the cycle: category kicker in colour, name, grey `14 sessions · reached step 7 of 10` (cycle sessions; the last logged step), and segmented `Done · Extend · Backlog` with nothing selected until tapped **(call: the Segmented thumb is hidden while unset)**. Skills already done this month: a dimmer tile `✓ name` / `done Dec 10 · explored: X, Y`. **Next** (primary), disabled until every open skill has an outcome.
- **Step 2 of 2**, title = the next month. Grey line `3–4 skills, at least one per category. Continuing: <extended>.` Then one section per category with an aside `needs one` or `optional`; rows = backlog skills (filled dot, name, hints, green ✓ when picked); skills with no steps are dimmed with `add steps first` and can't be picked. Swipe a row left to **Pass on** (neutral SwipeRow) with an Undo toast. Button **Start January · 3 skills**, disabled until the rule holds; under it, a grey reason when it doesn't (`Missing Time & feel`, `At most 4`). **‹ Back** returns to step 1.
- **Not due yet:** a tile "The December review opens on Dec 25." + link back to Today.
- **First use** (no cycle): step 2 only, titled "Pick your first skills", button **Start**.
- On start: navigate to Today, toast "January started".

## 7. Removing minutes **(decided)**

- **Database:** a new migration `20261215000013_drums_no_minutes.sql` drops `drums.sessions.minutes`. Views that select it (`active_skills`) are dropped and recreated without it. The trigger comment that mentions minutes is updated. **This deletes the stored durations for good once deployed** (Amir approved).
- **Chat:** `log_session` and `update_session` lose `minutes`; `get_drums` stops returning it; the status line drops `· N min`; tool descriptions and examples drop "20 min". `update_session` with only a note still works.
- **Seed:** sessions inserted without minutes.
- **Web:** no minutes in types, writes or screens.
- **Deploy order (for when Amir says deploy):** migration first, then `functions deploy mcp`, then the Pages build, back to back. Between the migration and the mcp deploy, chat logging fails (the old function still sends minutes); the old site fails the same way until Pages is deployed.

## 8. States every screen designs for (rule 8)

| State | What shows |
|---|---|
| First run | Today: "Pick your first skills" tile. Skills: empty backlog line + ＋. Songs: empty tile. Year: empty calendars, `0 DAYS PLAYED`. |
| Not enough data | Calendars just stay grey; no numbers to be wrong. |
| Off track | Not applicable: no warnings in drums (no orange). A gap in a calendar *is* the signal (the brief's "the widget is the reminder"). |
| Waiting | Not applicable. |
| Failed write | Red line under the sheet's button; sheet stays open. Load errors: red line with **Retry** at the top of the screen. |
| Midnight | "Today" and the calendar's today come from `core.local_today`. |
| Reduced motion / transparency | Handled by the kit (Sheet, Segmented, Toast) and the `press` class. The All-steps grow/shrink jumps instead of animating. |
| Laptop | See §9. |

## 9. Departures from the design rules

- **Rule 4.6 (laptop two columns):** drums keeps the phone layout centered at 576 px on wide screens. Its two main answers (this month, the year) are both calendars; side by side they'd repeat each other. **(call)**
- **Rule 5.3 (green means good):** green also names Technique (§5).
- **Rule 2.1 (one hero):** Today's hero is the set of three cards, not one shape **(decided by Amir's picks)**.
- **Rule 2.4 (wired views):** none; there's no chart to scrub.

## 10. Left to the builder

Exact component split, how the All-steps grow is animated (height spring or a second sheet state), query shapes for Recent and the month calendar, toast wording beyond what's fixed here, and test layout (tests come last, only when Amir asks).
