# Working on a module

A repeatable path from "I want to track X" to "I've used it for two weeks and adjusted it". Modules are built one at a time, in any order.

## 0. Pick the module

Pick whatever hurts most right now, not whatever is easiest to build. The first module also builds the shared core (see step 3), so expect it to take longer.

## 1. Write the brief (no code)

Create `docs/modules/<module>.md` and answer these in plain words:

1. **The question.** What does this module tell me that I'd act on? One or two sentences. If the honest answer is "nothing, it's just nice to see", stop. That's the Stronger trap.
2. **Real log lines.** At least five things I'd actually type to Claude, in my own shorthand. Example: `"drums 25 min, fill X at 92"`.
3. **What I look at.** The one screen or widget, and the 1–3 things it must show. Sketch it in text.
4. **What it tells me unprompted.** The nudges: what, when, and through which channel. "None" is a fine answer.
5. **Shape.** Which shape from [modules.md](../modules.md) it fits, or why it doesn't.
6. **Not in this module.** What I'm deliberately leaving out.

Review the brief before going further.

## 2. Model the data

- One Postgres schema named after the module.
- The smallest set of tables that records **what happened**: events and facts, not derived numbers.
- Every table: `user_id default auth.uid()` plus the "own rows" policy.
- **KPIs as views** (`security_invoker`). If the dashboard, chat, or widget needs a number, it's a view.
- Targets go in `core.targets`, not hard-coded.
- Changes only through **new migrations**. Never edit a migration that's already applied.
- A seed with realistic sample data, so the dashboard can be judged before real data exists.

## 3. Chat tools (the main way in)

- Narrow tools, one job each: `log_*` for writes, `get_*` for reads. Validate input.
- Explain **my shorthand in the tool description**, using the real log lines from the brief as examples.
- Writes are forgiving: upsert and merge where it makes sense, and create missing names (exercises, songs, categories) on the fly.
- Reads return what the views return. No KPI math in the tool.
- Test with MCP Inspector, then by actually chatting.

*(First module only: also build the shared core: the MCP Edge Function skeleton with auth, `core.targets`, the web app shell with login, and the UI kit.)*

## 4. Dashboard and widget

- A folder at `web/src/modules/<module>`, using only the shared UI kit and the Supabase client.
- Build the screen from the brief, phone first. Every element must answer the module's question.
- Follow [design-rules.md](design-rules.md): look, motion, layout, states and charts (hand-drawn SVG, no charting library).
- If it belongs on the home screen, expose a small view for the Scriptable widget.

## 5. Nudges

Wire up only the nudges the brief names, through the shared nudge channel. Each nudge should say what to do, not just what's wrong ("62 g protein so far, 78 to go" beats "Protein target missed").

## 6. Ship and verify

- `supabase db reset` runs cleanly; query the views by hand.
- Deploy the migration, functions, and site. Write down the exact commands in the module doc.
- State plainly what wasn't tested.

## 7. Live with it, then revise

Use it for **two weeks** of real logging. Then answer in the module doc:

- Did I log without friction? Which log lines failed?
- Did I look at the dashboard? Did it change anything I did?
- Which element did I never look at? Remove it.

Revising is expected. Modules are allowed to be rough.

## Definition of done (for a first version)

- I can log it in one chat sentence.
- I can see it on my phone in under five seconds.
- It has changed at least one decision or action in two weeks. If it hasn't, fix it or drop it.
