# Modules

Each module tracks one area of life. Most areas fit one of a few **shapes**, and modules with the same shape can share patterns:

| Shape | Meaning | Used by |
|---|---|---|
| Numbers over time + targets | A value logged often, shown as a trend against a target | nutrition (weight, intake) |
| Weekly quota | "At least N sessions of X per week" | training (mobility, maybe running) |
| Skill ladder | Items move through ordered stages toward "ready" | study, drums |
| Time-boxed commitment | A decision with a start, an end, and reminders | habits & decisions |
| Inbox | Capture now, sort later | experiments |
| Picker | Choose the next thing from a backlog | self-learning |

Every module below follows the same layout: **what it's for**, **what I said**, and **open questions**. "What I said" is decided. Everything else is a proposal.

---

## Training

**For:** keeping strength during a cut, staying consistent with mobility, and enjoying running again. Body weight moved to [Nutrition](#nutrition).

**What I said:**
- On a cut, make sure I'm **not losing reps** over time.
- Hit **2 ankle flexibility sessions and 2 wrist flexibility sessions per week**.
- Come back to **running, just for fun**. Not sure how to track it yet.

**Open:**
- "Not losing reps": per exercise against what baseline? What should happen when reps drop: a warning, or just a red cell?
- Running: a weekly quota ("ran this week? y/n"), or minutes, or distance? It's "for fun", so a light touch is probably right.
- Mobility: is "done" enough, or does any progression matter?

## Nutrition

**For:** eating and weight. Right now that means executing the cut; later, whatever phase comes next.

**Designed:** v1 (the cut): weight, daily intake estimated from plain words, protein, deficit/surplus days, ETA to goal. See [modules/nutrition.md](modules/nutrition.md).

## Drums

**For:** getting songs from my wishlist to "filmed cover" by finding and closing the gaps that block them.

**Shaping:** the practice system is being reworked in [modules/drums.md](modules/drums.md). It has a few active skills across three categories, each with a done condition and a time limit. The proposal below is superseded.

**What I said:**
- A **wishlist of songs** I want to film covers of.
- Songs have **bottlenecks**, e.g. "can't hold the speed of fill X", "can't keep up with ostinato Y".
- **Manage gaps to prioritize progress.**
- **Log practice sessions easily.**

**Proposal:** song → gaps → practice sessions. A gap can block several songs, so working the gap that unblocks the most (or the nearest) song is the priority. Progress on a gap could be a BPM ladder (e.g. 80 → 100 → target tempo).

**Open:**
- How do I measure a gap closing: BPM reached, a self-rating, or "clean 3 times in a row"?
- Song stages: wishlist → learning → ready to film → filmed?

## Study (university)

**For:** knowing how ready I am for each skill in a course, starting with Infinitesimal Calculus 1.

**What I said:** score each skill on a ladder:
`not touched → dry learning → dry learned → solved assignments → practicing test level → ready`

**Proposal:** course → skills → current stage, with a dated history so I can see movement. The dashboard shows the course as a readiness map, and maybe a countdown to the exam.

**Open:**
- Is there an exam date to count down to?
- Who defines the skill list: me by hand, or extracted once from the syllabus?
- I already have Linear Algebra study material and TickTick lists. Is that course in scope too?

## Habits & decisions

**For:** remembering decisions I made about how to live, and keeping them for the period I committed to.

**What I said:**
- A reminder for decisions, e.g. "no Tinder this month", or "don't change my philosophy about it this month".

**Proposal:** a commitment = statement + why + start + end + reminder rhythm. When it ends, the hub asks me to review it: keep, change, or drop. That links naturally to experiments.

**Open:**
- Reminder rhythm: daily? Only at tempting moments (not detectable)? A weekly review?
- Do I log slips, or is it purely a reminder?

## Experiments

**For:** a place for thoughts and material about how I want to live.

**What I said:**
- **Log thoughts as they come.**
- **Save bookmarks like Pocket**: a read/watch-later list for things related to experiments and decisions about my life.

**Proposal:** an inbox of thoughts and links, captured by chat (paste a link, say a thought). Each item can be tagged to an experiment or commitment. Read/watched gets marked off.

**Open:**
- What's an "experiment" exactly: a named trial with a start, an end, and a conclusion, or just a theme?
- My Obsidian vault already has Journal and Shadow Work folders. Does capture go to the hub, the vault, or both?
- iPhone share sheet for links (an iOS Shortcut that posts to the hub)?

## Self-learning (Linux)

**For:** choosing what to learn next and tracking it in my dedicated learning repo.

**What I said:**
- A **random wheel of fortune** to pick the next Linux topic.
- **Track progress using my repo** dedicated to this.

**Open:**
- Which is the source of truth for the topic list: the repo, with the hub reading it, or the hub?
- How does the repo show a topic is done (a folder, a checklist, a commit)?
- Weighted wheel (favor neglected topics) or truly random?

## Work

**For:** on my list of areas, but no needs stated yet. **Open entirely.**

## Finance

From the original prompt (transactions, monthly snapshots). **Not on my list of areas. Parked.**

---

## Scheduling (not a hub module)

**What I said:** social and logistics events live in **Google Calendar**. Tasks are mostly in my head or in Things, and I'm fine moving to **TickTick** for the connection to Claude. Unscheduled tasks are invisible to me. I want everything scheduled and visible in my calendar, and I want help finding slots for things I'd like to do.

**Proposal (agreed in principle):**
- Tasks go into TickTick by chat. Things retires.
- Link Google Calendar into TickTick, so events and time-blocked tasks show together.
- Finding a slot happens in chat: Claude reads the calendar through TickTick, proposes a time, and creates the task.
- Hub modules **suggest** what deserves a slot (the drum gap, the behind-quota mobility session, the wheel's Linux topic). I accept in chat and it becomes a scheduled TickTick task. What I actually did gets logged in the hub.

**Untested:** whether the TickTick connector reads linked-calendar free time well enough to find slots. Check this right after linking the calendar.
