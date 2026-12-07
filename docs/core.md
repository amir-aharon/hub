# Core idea

Last updated: 2026-12-07.

## What it is

One personal site that tracks how I'm doing across everything I'm juggling. I'm the only user. I'm a DevOps engineer, so I'm comfortable owning the stack.

## Why

I'm passionate about my life and about tracking it, but today the tracking is scattered across Notion, Things, my head, and my calendar. Nothing gives me one honest picture or tells me what to do next.

A previous attempt, **Stronger**, a gamified fitness app, was dropped because it felt **too gimmicky and too little useful**. That's the main lesson this project builds on.

## Principles

1. **Useful beats decorative.** Every number, chart, or nudge has to answer a question I'd act on. If I can't say what I'd do differently after seeing it, it doesn't ship. No badges or streaks for their own sake.
2. **Chat-first capture is king.** Logging happens by talking to Claude in my own shorthand ("14k steps 140g protein", "73.4", "drums 30 min on the fill from X"). If logging something takes more than one sentence, the module is wrong.
3. **The app is for seeing.** Dashboards should be easy and beautiful on iPhone (home-screen web app), laptop, and a Scriptable widget. Editing in the app is occasional and corrective.
4. **Use the right product for each challenge.** The hub doesn't rebuild what a good existing tool already does. Scheduling and tasks go to TickTick plus Google Calendar (see [modules.md](modules.md#scheduling-not-a-hub-module)).
5. **Modular and allowed to be rough.** Modules start minimal and change over time. They can be built one at a time, in any order.
6. **Nudges are first-class.** Some modules exist to say something to me (protein missed, ankle quota behind, the Tinder decision still stands). A module can push, not just display.

## Decisions already made

- Runs on **Supabase**.
- **One site** for every module, not one app per area.
- **Modular.** Modules don't need to be perfect at first, and changing them over time is expected.
- **Google Calendar** is my calendar. **TickTick** replaces Things for tasks, because it connects to Claude.

## Shared architecture (proposed, from the original prompt, not yet confirmed)

This is how I'd build the shared core. It still needs a proper review before the first module starts.

- **Module = Postgres schema = folder** in the web app (`web/src/modules/<module>`). Modules share only a UI kit, the Supabase client, and the `core` schema.
- **`core` schema** holds what every module needs:
  - `core.targets`: versioned targets (`valid_from`), e.g. `protein_g_daily = 140`.
  - Nudges: a shared way for a module to declare "tell me X when Y" (open: which channel, see below).
- **Every table** has `user_id default auth.uid()` plus a row-level "own rows" policy. Clients never send `user_id`.
- **KPIs live in SQL views** (`security_invoker`). The app, the chat connector, and the widget all read the views and never recompute KPIs themselves.
- **Chat connector:** an MCP server hosted as a Supabase Edge Function. Each module adds narrow tools, one job each. My shorthand is explained in the tool descriptions, not parsed in code.
- **Web:** Vite + React + TypeScript + Tailwind, an installable home-screen web app, dark theme, mobile-first. Static deploy.
- **Widget:** Scriptable reads views over Supabase's REST API with a read-only credential.
- **Auth:** email magic link for the site. Single-user secret plus a fixed owner ID for the connector at first, structured so it can move to proper OAuth later.

## Open questions for the core

- **Nudge channel.** Where do I get "shouted at"? Options: web push from the installed site (works on iOS 16.4+ for home-screen apps), a TickTick reminder, a messaging bot, or Claude mentioning it next time I chat. This needs deciding before nutrition or habits.
- **Finance.** It was half of the original prompt but isn't on my list of areas. Parked until I say otherwise.
- **Work.** It's on my list, but I haven't said what I'd track. Open.
- **Cross-module "what next".** Several modules can suggest what deserves a slot this week. Is there one "today / this week" screen that gathers them?
