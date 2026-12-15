# Drums redesign: handoff (Phase 1 done)

Built overnight 2026-12-14 → 15 on branch `drums-redesign`, in the worktree `.worktrees/drums-redesign`. Nothing has been pushed, merged or deployed.

## What's done

| Screen | What you get |
|---|---|
| **Today** (`/drums`) | One card per category, all the same height. Each card has the kicker in the category colour, the skill name, a grey step line (with "…" when it's too long), a small month calendar and a step bar. Below the cards: the Recent list, a review banner when the review is due, and a first-run tile. |
| **Log sheet** | Tap a card to open it. It shows a 3-step ladder; "All N" turns the sheet into the full step list. Date is Today / Yesterday / Earlier…, plus a note. Tap a Recent row to edit or delete it; Delete has Undo. Exploring a done category opens a picker that lists the pool, plus "New skill…". |
| **Skills** | The In progress list, then Backlog / Done / Passed on. Tap a skill to edit its name, category and steps (drag to reorder, red minus to remove). The state button has Undo. |
| **Songs** | Ready and Blocked groups. Coloured dots show each skill: filled means done, a ring means not yet. Add, edit, and delete with Undo. |
| **Year** | The last 12 months for one category at a time. Tap a day to see its sessions, then open one to edit. A Months list sits below. |
| **Review** (`/drums/review`) | Step 1: choose Done / Extend / Backlog for each open skill. Step 2: pick next month's skills. Swipe a skill left to Pass on (with Undo). A grey line under Start says why it can't start yet. There is also a not-due tile and a first-use mode. |
| **No minutes** | The `minutes` column is removed from the database (migration 0013), chat, seed and screens. |

The old screens and their tests are deleted.

## How to run it locally

This worktree has its own Supabase stack, separate from `nutrition-v1`:

- Ports are 553xx (API 55321, Studio 55323).
- `supabase/config.jsonc` is changed locally and marked skip-worktree. **Don't commit it.**

```
cd .worktrees/drums-redesign
npx supabase start                      # if it's not running
npm --prefix web run dev -- --port 5181 --strictPort
```

Sign in as `owner@example.local` with password `drums-local-1`. This is a local-only password set through the admin API; after any `db reset`, set it again.

## Things to try

1. Log a step from a card, then delete it from Recent and tap Undo.
2. Tap "All N" on a skill with more than 3 steps.
3. On Year, switch categories and tap a green day.
4. In Skills, add a skill, then drag its steps into a new order.
5. Review: it opens Dec 25. To try it earlier on the local stack, move the cycles back a month (`update drums.cycles set label_month = label_month - interval '1 month'`, one row at a time, oldest first), then `npx supabase db reset` afterwards.

## Open questions for Amir

- Review step 2 puts "‹ Back" at the top left instead of next to Start. Keep it?
- When fewer than 3 skills are picked, the reason line also says "At least 3". The spec didn't list that reason.

## Phase 2: deploy (when you say)

The order is in `docs/modules/drums.md` under "Deploy (redesign)". Run the steps back to back:

1. Migration
2. `functions deploy mcp`
3. Pages build and deploy

**The migration deletes the stored session durations for good.**

## Phase 3: tests (when you ask)

These still reference minutes and fail until Phase 3:

- `tests/unit/drums.test.ts`
- the drums DB tests
- the drums integration tests

The deleted web tests (Home, LogSheet, Review, Skills) need replacing for the new screens. The plan's Review Focus lists the five cases to pin first.
