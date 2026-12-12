// Requires: npx supabase start (seeded) + npm run functions:serve
import { describe, expect, it } from "vitest";
import { BASE, WEIGH_TOKEN, WIDGET_TOKEN } from "./env.ts";

const weigh = (body: unknown, token = WEIGH_TOKEN) =>
  fetch(`${BASE}/weigh`, { method: "POST", headers: { "x-hub-token": token, "content-type": "application/json" }, body: JSON.stringify(body) });
const widget = (token = WIDGET_TOKEN) => fetch(`${BASE}/widget`, { headers: { "x-hub-token": token } });

describe("weigh", () => {
  it("logs a weight and replies with the status line", async () => {
    const r = await weigh({ weight: "82,1" });
    expect(r.status).toBe(200);
    expect(await r.text()).toMatch(/^82\.1 · avg /);
  });
  it("rejects a typo and stores nothing", async () => {
    const r = await weigh({ weight: 821 });
    expect(r.status).toBe(400);
    expect(await r.text()).toContain("between 30 and 250");
    const w = await (await widget()).json();
    expect(w.latestWeight).not.toBe(821);
  });
  it("rejects the widget token", async () => {
    expect((await weigh({ weight: 80 }, WIDGET_TOKEN)).status).toBe(401);
  });
});

describe("widget", () => {
  it("returns the payload", async () => {
    const r = await widget();
    expect(r.status).toBe(200);
    const j = await r.json();
    for (const k of ["currentAvg", "rateKgWk", "etaWeeks", "weekBalance", "proteinG", "topWarning", "warnings"]) expect(j).toHaveProperty(k);
  });
  it("rejects the weigh token", async () => {
    expect((await widget(WEIGH_TOKEN)).status).toBe(401);
  });
});
