// Requires: npx supabase start (seeded) + npm run functions:serve
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { BASE, CONNECTOR_SECRET, OWNER_ID } from "./env.ts";

let client: Client;
type R = { content: { type: string; text: string }[]; isError?: boolean };
const call = async (name: string, args: Record<string, unknown> = {}) => (await client.callTool({ name, arguments: args })) as R;
const text = (r: R) => r.content.map((c) => c.text).join("\n");
const today = async () => JSON.parse(text(await call("get_today"))).today;

/** Direct SQL on the local stack, for state the connector can't set up or show. */
const sql = (q: string) =>
  execFileSync("docker", ["exec", "-i", "supabase_db_nutrition-v1", "psql", "-U", "postgres", "-qAt", "-v", "ON_ERROR_STOP=1"],
    { input: q, encoding: "utf8" }).trim();
const sessionCount = () => Number(sql(`select count(*) from drums.sessions where user_id = '${OWNER_ID}'`));
const drums = async () => JSON.parse(text(await call("get_drums")));
type Entry = { name: string; steps: { id: number; position: number; title: string }[]; recent: { id: number; note: string | null; played_on: string }[] };
const activeSkill = async (name: string): Promise<Entry> => (await drums()).active.find((a: Entry) => a.name === name);
const sessionId = (r: R) => Number(text(r).match(/session (\d+)/)![1]);

beforeAll(async () => {
  client = new Client({ name: "test", version: "1" });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${BASE}/mcp/${CONNECTOR_SECRET}`)));
});
afterAll(async () => {
  await call("set_setting", { key: "timezone", value: "Asia/Jerusalem" });
  await client.close();
});

describe("mcp connector", () => {
  it("lists exactly the 18 tools", async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([
      "delete_food_entry", "get_progress", "get_today", "get_week", "list_pending_food", "log_food", "log_weight",
      "manage_product", "set_setting", "set_target", "tag_day", "update_food_entry",
      "add_skill", "delete_session", "get_drums", "log_session", "update_session", "update_skill",
    ].sort());
  });

  it("logs products and estimates, and today's totals move by exactly that", async () => {
    const before = await today();
    const r = await call("log_food", { items: [
      { product: "bar", servings: 2 },
      { description: "schnitzel, rice, salad", kcal_low: 700, kcal_high: 950, protein_g: 45 },
    ] });
    expect(r.isError).toBeFalsy();
    expect(text(r)).toContain(" · ");
    const after = await today();
    expect(Number(after.kcal_low) - Number(before.kcal_low)).toBe(1100);
    expect(Number(after.kcal_high) - Number(before.kcal_high)).toBe(1350);
  });

  it("rejects an unknown product and logs nothing", async () => {
    const before = await today();
    const r = await call("log_food", { items: [{ product: "shake" }, { product: "pizza" }] });
    expect(r.isError).toBe(true);
    expect(text(r)).toContain("shake");
    expect((await today()).kcal_low).toEqual(before.kcal_low);
  });

  it("re-tagging a day replaces the tag", async () => {
    const day = (await today()).day;
    const d = new Date(Date.parse(day + "T00:00:00Z") - 86400000).toISOString().slice(0, 10);
    expect((await call("tag_day", { day: d, status: "deficit" })).isError).toBeFalsy();
    expect((await call("tag_day", { day: d, status: "surplus" })).isError).toBeFalsy();
    const week = JSON.parse(text(await call("get_week", { week_start: d })));
    expect(week.days.find((x: { day: string }) => x.day === d).status).toBe("surplus");
  });

  it("rejects a weight typo", async () => {
    const r = await call("log_weight", { weight_kg: 821 });
    expect(r.isError).toBe(true);
  });

  it("defaults eaten_on to the user's local date, not UTC", async () => {
    await call("set_setting", { key: "timezone", value: "Pacific/Kiritimati" });
    const expected = new Intl.DateTimeFormat("en-CA", { timeZone: "Pacific/Kiritimati" }).format(new Date());
    const r = await call("log_food", { items: [{ product: "shake" }] });
    expect(text(r)).toContain(`on ${expected}`);
    expect((await today()).day).toBe(expected);
  });

  it("rejects a bad timezone", async () => {
    expect((await call("set_setting", { key: "timezone", value: "Mars/Olympus" })).isError).toBe(true);
  });

  it("list_pending_food returns the seeded pending entry", async () => {
    const rows = JSON.parse(text(await call("list_pending_food")));
    expect(rows.map((r: { description: string }) => r.description)).toContain("late lunch at a cafe, not estimated yet");
    expect(rows[0]).toMatchObject({ id: expect.any(Number), eaten_on: expect.any(String) });
  });

  it("update_food_entry on a pending entry needs all three numbers, then makes it an estimate", async () => {
    const id = Number(sql(`insert into nutrition.food_entries (user_id, eaten_on, description, servings, kind)
      values ('${OWNER_ID}', current_date, 'test pending meal', 1, 'pending') returning id`).split("\n")[0]);
    try {
      const kind = () => sql(`select kind from nutrition.food_entries where id = ${id}`);
      const r = await call("update_food_entry", { id, kcal_low: 500 });
      expect(r.isError).toBe(true);
      expect(text(r)).toContain("a meal to estimate needs kcal_low, kcal_high and protein_g together");
      expect(kind()).toBe("pending");
      const ok = await call("update_food_entry", { id, kcal_low: 500, kcal_high: 700, protein_g: 30 });
      expect(ok.isError).toBeFalsy();
      expect(kind()).toBe("estimate");
      expect(JSON.parse(text(await call("list_pending_food"))).map((x: { id: number }) => x.id)).not.toContain(id);
    } finally {
      sql(`delete from nutrition.food_entries where id = ${id}`);
    }
  });

  it("set_target accepts pace_tolerance_kg_per_week", async () => {
    const r = await call("set_target", { key: "pace_tolerance_kg_per_week", value: 0.3 });
    expect(r.isError).toBeFalsy();
    expect(text(r)).toContain("pace_tolerance_kg_per_week = 0.3");
    expect(sql(`select value from core.targets where user_id = '${OWNER_ID}' and key = 'pace_tolerance_kg_per_week' order by valid_from desc limit 1`)).toBe("0.3");
  });

  it("returns 404 for a wrong secret", async () => {
    const r = await fetch(`${BASE}/mcp/wrong`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    expect(r.status).toBe(404);
  });
});

// Each run starts from a fresh drums seed: the owner's drums rows are cleared and
// supabase/seed_drums.sql is loaded again. The last test runs a review, so order matters.
const DRUMS_SEED = readFileSync(new URL("../../supabase/seed_drums.sql", import.meta.url), "utf8");

describe("mcp drums tools", () => {
  beforeAll(() => {
    // Children before parents: a step with sessions can't be deleted.
    sql(`begin;
      ${["song_skills", "songs", "sessions", "cycle_skills", "cycles", "skill_steps", "skills"]
        .map((t) => `delete from drums.${t} where user_id = '${OWNER_ID}';`).join("\n")}
      ${DRUMS_SEED}
      commit;`);
  });

  it("get_drums returns the seeded active skills with step ids", async () => {
    const d = await drums();
    expect(d.active).toHaveLength(4);
    expect((await activeSkill("Triplet coordination")).steps[2]).toMatchObject({ position: 3, id: expect.any(Number) });
    expect(d.exploring.map((e: { category: string }) => e.category)).toContain("technique");
    expect(d.review).toMatchObject({ due: expect.any(Boolean), due_on: expect.any(String) });
  });

  it("log_session logs on the owner's local day and replies with the status line", async () => {
    await call("set_setting", { key: "timezone", value: "Pacific/Kiritimati" });
    const expected = new Intl.DateTimeFormat("en-CA", { timeZone: "Pacific/Kiritimati" }).format(new Date());
    const r = await call("log_session", { skill: "triplet", step: 3 });
    expect(r.isError).toBeFalsy();
    expect(text(r)).toContain("Triplet coordination · step 3 · ");
    expect(text(r)).toContain("coord ✓ today");
    const logged = (await activeSkill("Triplet coordination")).recent.find((x) => x.id === sessionId(r));
    expect((await drums()).today).toBe(expected);
    expect(logged?.played_on).toBe(expected);
    await call("set_setting", { key: "timezone", value: "Asia/Jerusalem" });
  });

  it("log_session asks for the step of an active skill and logs nothing", async () => {
    const before = sessionCount();
    const r = await call("log_session", { skill: "triplet" });
    expect(r.isError).toBe(true);
    expect(text(r)).toContain("Which step of Triplet coordination? 1 snare triplets");
    expect(sessionCount()).toBe(before);
  });

  it("log_session with an ambiguous name logs nothing", async () => {
    const before = sessionCount();
    const r = await call("log_session", { skill: "rl", step: 1 });
    expect(r.isError).toBe(true);
    expect(text(r)).toContain("matches several");
    expect(sessionCount()).toBe(before);
  });

  it("log_session explores a backlog technique skill without a step", async () => {
    const r = await call("log_session", { skill: "RLRK fills" });
    expect(r.isError).toBeFalsy();
    expect(text(r)).toContain("RLRK fills · no step · ");
  });

  it("update_session changes the note; delete_session removes it", async () => {
    const id = sessionId(await call("log_session", { skill: "shuffle", step: 1 }));
    const u = await call("update_session", { id, note: "felt steady" });
    expect(text(u)).toContain("Half-time shuffle · step 1 · ");
    expect((await activeSkill("Half-time shuffle")).recent.find((x) => x.id === id)?.note).toBe("felt steady");
    const before = sessionCount();
    expect((await call("delete_session", { id })).isError).toBeFalsy();
    expect(sessionCount()).toBe(before - 1);
    expect((await call("delete_session", { id })).isError).toBe(true);
  });

  it("add_skill puts a skill with steps in the backlog", async () => {
    const r = await call("add_skill", { name: "Six stroke roll", category: "technique", steps: ["slow", "at 100"] });
    expect(text(r)).toBe('added "Six stroke roll" (Technique, 2 steps) to the backlog.');
    expect(sql(`select state || ' ' || step_count from drums.pool where user_id = '${OWNER_ID}' and name = 'Six stroke roll'`))
      .toBe("backlog 2");
  });

  it("update_skill refusing a used step leaves the name unchanged", async () => {
    const r = await call("update_skill", { skill: "triplet", name: "Renamed", steps: [{ title: "only" }] });
    expect(r.isError).toBe(true);
    expect(text(r)).toContain("Step has sessions; rename or move it instead");
    expect(await activeSkill("Triplet coordination")).toBeDefined();
  });

  it("get_drums lists the steps of pool skills, so they can be edited", async () => {
    const groove = (await drums()).pool.find((s: Entry) => s.name === "7/8 groove");
    expect(groove.steps.map((s: { title: string }) => s.title)).toEqual(["count it", "ride only", "full groove", "with fills"]);
    expect(groove.steps[0].id).toEqual(expect.any(Number));
  });

  it("update_skill refuses step ids that aren't this skill's and keeps the steps", async () => {
    const steps = () => sql(`select string_agg(st.title, ',' order by st.position) from drums.skill_steps st
      join drums.skills s on s.id = st.skill_id where s.user_id = '${OWNER_ID}' and s.name = '7/8 groove'`);
    const before = steps();
    const r = await call("update_skill", { skill: "7/8 groove", steps: [{ id: 1, title: "count it out loud" }, { id: 2, title: "ride only" }] });
    expect(r.isError).toBe(true);
    expect(text(r)).toContain("count it"); // lists the real steps and their ids
    expect(steps()).toBe(before);
    const ok = await call("update_skill", { skill: "7/8 groove", steps: [{ title: "count it" }, { title: "with fills" }] });
    expect(text(ok)).toBe('updated "7/8 groove". Steps: 1 count it, 2 with fills');
  });

  it("log_session for yesterday on a skill that today's review sent to backlog is accepted", async () => {
    // Move every cycle back a month so the review is due, then review as the site does.
    sql(`
      do $$
      declare c record; ids jsonb; pick bigint;
      begin
        for c in select id from drums.cycles where user_id = '${OWNER_ID}' order by label_month loop
          update drums.cycles set label_month = label_month - interval '1 month' where id = c.id;
        end loop;
        select id into pick from drums.skills where user_id = '${OWNER_ID}' and name = 'Six stroke roll';
        select jsonb_object_agg(s.id, case when s.name = 'RLKK linear' then 'backlog' else 'extended' end) into ids
        from drums.cycles cy join drums.cycle_skills cs on cs.cycle_id = cy.id join drums.skills s on s.id = cs.skill_id
        where cy.user_id = '${OWNER_ID}' and cy.reviewed_on is null and s.state = 'in_progress';
        perform set_config('request.jwt.claims', '{"sub":"${OWNER_ID}","role":"authenticated"}', true);
        perform drums.start_cycle(ids, array[pick]);
      end $$;`);
    const d = await drums();
    expect(d.active.map((a: Entry) => a.name)).not.toContain("RLKK linear");
    const yesterday = new Date(Date.parse(d.today + "T00:00:00Z") - 86400000).toISOString().slice(0, 10);
    const r = await call("log_session", { skill: "RLKK", step: 1, date: yesterday });
    expect(text(r)).toContain("RLKK linear · step 1 · for ");
    expect(r.isError).toBeFalsy();

    // An exact name from that day beats a loose match among this month's skills.
    sql(`update drums.skills set name = 'Triplet' where user_id = '${OWNER_ID}' and name = 'RLKK linear'`);
    const exact = await call("log_session", { skill: "triplet", step: 1, date: yesterday });
    expect(text(exact)).toContain("Triplet · step 1 · for ");
  });
});
