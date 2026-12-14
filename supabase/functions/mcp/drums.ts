// Drums tools for the hub connector: quick session logging from the phone, and
// handing a skill planned in chat to the site's pool. Cycles, the review, songs,
// marking done and passing on stay in the site.
import { McpServer } from "npm:@modelcontextprotocol/sdk@1.32.2/server/mcp.js";
import { z } from "npm:zod@3.25.76";
import { drm, localToday, OWNER_ID } from "../_shared/db.ts";
import {
  type Category,
  formatDrumsStatus,
  friendlyDb,
  matchByName,
  matchStep,
  type StepLite,
} from "../_shared/drums.ts";
import { fail, guard, json, ok, type Result } from "./result.ts";

const CATEGORY_LABEL: Record<Category, string> = {
  technique: "Technique",
  coordination: "Coordination",
  time_feel: "Time & feel",
};
const category = z.enum(["technique", "coordination", "time_feel"]);
const dateArg = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "use YYYY-MM-DD");
const ref = z.union([z.string(), z.number()]);

const DRUMS_SHORTHAND = `The user practises drums and logs right after a sitting, in their own shorthand, e.g.:
- "triplets step 3, 20 min, solid by the end" → log_session (skill "triplets", step 3, 20 min, note "solid by the end")
- "singles step 1 15 min, weak day" → log_session (going back to an earlier step is normal; don't comment on it)
- "yesterday shuffle step 2 10 min" → log_session with date = yesterday
- "explored RLRK fills 10 min" → log_session with no step (exploring a skill in a finished category)
- "that was 30 min, not 20" → get_drums for the session id, then update_session
- "add to pool: 7/8 groove, time, steps: count it, ride only, full groove, with fills" → add_skill
Call get_drums first when unsure of skill names, steps or session ids. Pass the user's words for skills and steps; the tools match them.
Never invent BPM, ratings or scores: a session is skill · step · minutes · an optional note in the user's words.
Marking a skill done, the monthly review, picking skills, songs and passing on happen in the site, not here.`;

type Db = { message: string; code?: string } | null;
const dbFail = (e: Db) => fail(friendlyDb(e?.message ?? "unknown error"));
const must = <T>(r: { data: T | null; error: Db }): T => {
  if (r.error) throw new Error(friendlyDb(r.error.message));
  return r.data as T;
};

type ActiveRow = {
  skill_id: number;
  name: string;
  category: Category;
  state: string;
  done_on: string | null;
  month_n: number;
  recent: unknown[];
  category_exploring: boolean;
  explored: unknown[];
};
type Skill = { id: number; name: string; category: Category; state: string };

async function stepsOf(skillIds: number[]): Promise<Map<number, StepLite[]>> {
  const by = new Map<number, StepLite[]>(skillIds.map((id) => [id, []]));
  if (skillIds.length === 0) return by;
  const rows = must(
    await drm().from("skill_steps").select("id,skill_id,position,title").eq("user_id", OWNER_ID)
      .in("skill_id", skillIds).order("position"),
  ) as (StepLite & { skill_id: number })[];
  for (const { skill_id, ...s } of rows) by.get(skill_id)?.push(s);
  return by;
}

async function review() {
  return must(
    await drm().from("open_cycle").select("label_month,due_on,due,weekend_start,weekend_end")
      .eq("user_id", OWNER_ID).maybeSingle(),
  ) as { label_month: string; due_on: string; due: boolean; weekend_start: string; weekend_end: string } | null;
}

/** Everything chat needs to log: the month's skills with their steps, and what can be explored. */
async function loadDrums() {
  const [today, rev, activeRows] = await Promise.all([
    localToday(),
    review(),
    drm().from("active_skills").select("skill_id,name,category,state,done_on,month_n,recent,category_exploring,explored")
      .eq("user_id", OWNER_ID).order("category").order("name").then(must) as Promise<ActiveRow[]>,
  ]);
  const exploringCats = [...new Set(activeRows.filter((a) => a.category_exploring).map((a) => a.category))];
  const explorable: Skill[] = exploringCats.length
    ? must(
      await drm().from("skills").select("id,name,category,state").eq("user_id", OWNER_ID)
        .in("category", exploringCats).in("state", ["backlog", "done"]).order("name"),
    )
    : [];
  const steps = await stepsOf([...new Set([...activeRows.map((a) => a.skill_id), ...explorable.map((s) => s.id)])]);
  return { today, rev, activeRows, exploringCats, explorable, steps };
}

/** A past day may belong to an earlier month (e.g. before today's review): ask the database, skill by skill. */
async function loggableOn(day: string): Promise<Skill[]> {
  const pool = must(
    await drm().from("skills").select("id,name,category,state").eq("user_id", OWNER_ID).order("name"),
  ) as Skill[];
  const kinds = await Promise.all(
    pool.map((s) => drm().rpc("session_kind", { p_user: OWNER_ID, p_skill: s.id, p_day: day }).then(must)),
  );
  return pool.filter((_, i) => kinds[i] != null);
}

async function statusFor(s: { skill_id: number; step_id: number | null; minutes: number; played_on: string }) {
  const [today, rev, skill, step] = await Promise.all([
    localToday(),
    review(),
    drm().from("skills").select("name").eq("id", s.skill_id).eq("user_id", OWNER_ID).single().then(must),
    s.step_id == null
      ? Promise.resolve(null)
      : drm().from("skill_steps").select("position").eq("id", s.step_id).single().then(must),
  ]);
  const hits = must(
    await drm().from("category_days").select("category").eq("user_id", OWNER_ID).eq("day", today).eq("hit", true),
  ) as { category: Category }[];
  return formatDrumsStatus({
    skill: (skill as { name: string }).name,
    stepPosition: (step as { position: number } | null)?.position ?? null,
    minutes: s.minutes,
    playedOn: s.played_on,
    today,
    hitsToday: hits.map((h) => h.category),
    review: rev ? { due: rev.due, dueOn: rev.due_on } : null,
  });
}

const stepList = (steps: StepLite[]) => steps.map((s) => `${s.position} ${s.title}`).join(", ");

export function registerDrumsTools(server: McpServer) {
  server.registerTool("get_drums", {
    description: `Drums: this month's skills with their steps and last 3 sessions (with ids), the categories open for exploring, every other skill in the pool with its step ids (pool), and the review date. Read-only.\n\n${DRUMS_SHORTHAND}`,
    inputSchema: {},
  }, guard(async (): Promise<Result> => {
    const d = await loadDrums();
    const month = new Set(d.activeRows.map((a) => a.skill_id));
    const others = ((must(
      await drm().from("skills").select("id,name,category,state").eq("user_id", OWNER_ID).order("name"),
    ) as Skill[])).filter((s) => !month.has(s.id));
    const otherSteps = await stepsOf(others.map((s) => s.id));
    return json({
      today: d.today,
      review: d.rev,
      active: d.activeRows.map((a) => ({
        id: a.skill_id,
        name: a.name,
        category: a.category,
        state: a.state,
        month_n: a.month_n,
        steps: d.steps.get(a.skill_id) ?? [],
        recent: a.recent,
      })),
      exploring: d.exploringCats.map((c) => ({
        category: c,
        skills: d.explorable.filter((s) => s.category === c).map(({ id, name, state }) => ({ id, name, state })),
        recent: d.activeRows.find((a) => a.category === c)?.explored ?? [],
      })),
      pool: others.map((s) => ({ ...s, steps: otherSteps.get(s.id) ?? [] })),
    });
  }));

  server.registerTool("log_session", {
    description: `Drums: log one practice sitting on one skill. skill may be the user's words ("triplets") or an id. step is the step's number as listed (its position, e.g. 3) or words from its title ("good enough"), never a step id. step is required for this month's skills and left out when exploring. date defaults to the user's local today; pass it only when they say another day. note is the user's own words, if any.\n\n${DRUMS_SHORTHAND}`,
    inputSchema: {
      skill: ref,
      step: ref.optional(),
      minutes: z.number().int().min(1).max(600),
      date: dateArg.optional(),
      note: z.string().optional(),
    },
  }, guard(async ({ skill, step, minutes, date, note }) => {
    const d = await loadDrums();
    const candidates: Skill[] = [
      ...d.activeRows.map((a) => ({ id: a.skill_id, name: a.name, category: a.category, state: a.state })),
      ...d.explorable.filter((s) => !d.activeRows.some((a) => a.skill_id === s.id)),
    ];
    const past = date !== undefined && date < d.today;
    const loggable = past ? await loggableOn(date) : candidates;
    if (loggable.length === 0) {
      return fail(past ? `No skill could be logged on ${date}. Nothing was logged.` : "No skills this month yet. Pick them in the site first.");
    }
    const m = matchByName(loggable, skill);
    if (!m.ok) return fail(`${m.error}. Nothing was logged.`);
    const steps = d.steps.get(m.item.id) ?? (await stepsOf([m.item.id])).get(m.item.id) ?? [];
    let stepId: number | null = null;
    if (step !== undefined && step !== "") {
      const s = matchStep(steps, step);
      if (!s.ok) return fail(`${s.error}. Nothing was logged.`);
      stepId = s.step.id;
    } else if (d.activeRows.some((a) => a.skill_id === m.item.id && a.done_on == null) && steps.length) {
      return fail(`Which step of ${m.item.name}? ${stepList(steps)}. Nothing was logged.`);
    }
    const row = {
      user_id: OWNER_ID,
      skill_id: m.item.id,
      step_id: stepId,
      minutes,
      played_on: date ?? d.today,
      note: note?.trim() || null,
    };
    const { data, error } = await drm().from("sessions").insert(row).select("id").single();
    if (error) return dbFail(error);
    return ok(`logged (session ${data.id}).\n${await statusFor(row)}`);
  }));

  server.registerTool("update_session", {
    description: `Drums: correct a logged session (ids from get_drums). Only pass the fields to change. step is matched against that session's skill.\n\n${DRUMS_SHORTHAND}`,
    inputSchema: {
      id: z.number().int(),
      step: ref.optional(),
      minutes: z.number().int().min(1).max(600).optional(),
      date: dateArg.optional(),
      note: z.string().optional(),
    },
  }, guard(async ({ id, step, minutes, date, note }) => {
    const cur = must(
      await drm().from("sessions").select("id,skill_id,step_id,minutes,played_on").eq("id", id)
        .eq("user_id", OWNER_ID).maybeSingle(),
    ) as { id: number; skill_id: number; step_id: number | null; minutes: number; played_on: string } | null;
    if (!cur) return fail(`No session ${id}. Call get_drums for ids.`);
    const patch: Record<string, unknown> = {};
    if (step !== undefined) {
      const s = matchStep((await stepsOf([cur.skill_id])).get(cur.skill_id) ?? [], step);
      if (!s.ok) return fail(`${s.error}. Nothing was changed.`);
      patch.step_id = s.step.id;
    }
    if (minutes !== undefined) patch.minutes = minutes;
    if (date !== undefined) patch.played_on = date;
    if (note !== undefined) patch.note = note.trim() || null;
    if (Object.keys(patch).length === 0) return fail("Nothing to change.");
    const { data, error } = await drm().from("sessions").update(patch).eq("id", id).eq("user_id", OWNER_ID)
      .select("skill_id,step_id,minutes,played_on").single();
    if (error) return dbFail(error);
    return ok(`updated session ${id}.\n${await statusFor(data)}`);
  }));

  server.registerTool("delete_session", {
    description: "Drums: delete a logged session (ids from get_drums). Only when the user asks to remove it.",
    inputSchema: { id: z.number().int() },
  }, guard(async ({ id }) => {
    const { data, error } = await drm().from("sessions").delete().eq("id", id).eq("user_id", OWNER_ID).select("id");
    if (error) return dbFail(error);
    if (!data?.length) return fail(`No session ${id}. Call get_drums for ids.`);
    return ok(`deleted session ${id}.`);
  }));

  server.registerTool("add_skill", {
    description: `Drums: add a skill to the site's pool (backlog), usually after planning it with the user. steps are ordered; the last one is "good enough", the point where the user may stop. Use the user's words for the name and steps. It does not start the skill: picking happens at the monthly review in the site.\n\n${DRUMS_SHORTHAND}`,
    inputSchema: {
      name: z.string().trim().min(1),
      category,
      steps: z.array(z.string()).default([]),
    },
  }, guard(async ({ name, category, steps }) => {
    const { data, error } = await drm().from("skills").insert({ user_id: OWNER_ID, name, category })
      .select("id").single();
    if (error?.code === "23505") return fail(`A skill named "${name}" already exists. Nothing was added.`);
    if (error) return dbFail(error);
    if (steps.length) {
      const { error: se } = await drm().rpc("save_steps_for", {
        p_user: OWNER_ID,
        p_skill: data.id,
        p_steps: steps.map((title) => ({ title })),
      });
      if (se) {
        await drm().from("skills").delete().eq("id", data.id).eq("user_id", OWNER_ID);
        return fail(`${friendlyDb(se.message)}. Nothing was added.`);
      }
    }
    const n = steps.length;
    return ok(`added "${name}" (${CATEGORY_LABEL[category]}, ${n} step${n === 1 ? "" : "s"}) to the backlog.`);
  }));

  server.registerTool("update_skill", {
    description: `Drums: rename a skill, change its category, or replace its steps. skill may be its name in the user's words or its id; any skill in the pool. steps, when given, is the whole new ordered list: keep an existing step's id to keep its sessions (get ids from get_drums), leave id out for a new step; steps not in the list are removed; a step that has sessions can't be dropped. The category is fixed once a skill has been in a month.\n\n${DRUMS_SHORTHAND}`,
    inputSchema: {
      skill: ref,
      name: z.string().trim().min(1).optional(),
      category: category.optional(),
      steps: z.array(z.object({ id: z.number().int().optional(), title: z.string() })).optional(),
    },
  }, guard(async ({ skill, name, category, steps }) => {
    const pool = must(
      await drm().from("skills").select("id,name,category,state").eq("user_id", OWNER_ID).order("name"),
    ) as Skill[];
    const m = matchByName(pool, skill);
    if (!m.ok) return fail(`${m.error}. Nothing was changed.`);
    const have = (await stepsOf([m.item.id])).get(m.item.id) ?? [];
    const ids = (steps ?? []).flatMap((s) => (s.id === undefined ? [] : [s.id]));
    // A wrong id would silently drop the real step, so refuse the whole edit and show the real ids.
    if (ids.some((id, i) => !have.some((h) => h.id === id) || ids.indexOf(id) !== i)) {
      const real = have.map((h) => `id ${h.id}: ${h.title}`).join(", ") || "none";
      return fail(`Those step ids don't match "${m.item.name}". Its steps are ${real}. Nothing was changed.`);
    }
    const cur = steps ?? have.map(({ id, title }) => ({ id, title }));
    const newName = name ?? m.item.name;
    const { error } = await drm().rpc("save_skill_for", {
      p_user: OWNER_ID,
      p_skill: m.item.id,
      p_name: newName,
      p_category: category ?? m.item.category,
      p_steps: cur,
    });
    if (error?.code === "23505") return fail(`A skill named "${newName}" already exists. Nothing was changed.`);
    if (error) return fail(`${friendlyDb(error.message)}. Nothing was changed.`);
    const now = (await stepsOf([m.item.id])).get(m.item.id) ?? [];
    return ok(`updated "${newName}".${now.length ? ` Steps: ${stepList(now)}` : ""}`);
  }));
}
