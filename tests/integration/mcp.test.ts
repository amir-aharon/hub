// Requires: npx supabase start (seeded) + npm run functions:serve
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { BASE, CONNECTOR_SECRET } from "./env.ts";

let client: Client;
type R = { content: { type: string; text: string }[]; isError?: boolean };
const call = async (name: string, args: Record<string, unknown> = {}) => (await client.callTool({ name, arguments: args })) as R;
const text = (r: R) => r.content.map((c) => c.text).join("\n");
const today = async () => JSON.parse(text(await call("get_today"))).today;

beforeAll(async () => {
  client = new Client({ name: "test", version: "1" });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${BASE}/mcp/${CONNECTOR_SECRET}`)));
});
afterAll(async () => {
  await call("set_setting", { key: "timezone", value: "Asia/Jerusalem" });
  await client.close();
});

describe("mcp connector", () => {
  it("lists exactly the 11 tools", async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([
      "delete_food_entry", "get_progress", "get_today", "get_week", "log_food", "log_weight",
      "manage_product", "set_setting", "set_target", "tag_day", "update_food_entry",
    ]);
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

  it("returns 404 for a wrong secret", async () => {
    const r = await fetch(`${BASE}/mcp/wrong`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    expect(r.status).toBe(404);
  });
});
