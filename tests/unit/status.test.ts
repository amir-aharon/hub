import { describe, expect, it } from "vitest";
import { formatStatus, type StatusInput } from "../../supabase/functions/_shared/status.ts";

const base: StatusInput = { latestWeight: 82.1, currentAvg: 82.4, rateKgWk: -0.6, etaWeeks: 10.2, goalKg: 76, weekBalance: 3, unconfirmed: 1, pendingCount: 0 };

describe("formatStatus", () => {
  it("formats the full status line", () => {
    expect(formatStatus(base)).toBe("82.1 · avg 82.4 · ↓0.6/wk · ~11 wks to 76 · week +3 · 1 day to confirm");
  });
  it("handles a fresh install", () => {
    expect(formatStatus({ latestWeight: null, currentAvg: null, rateKgWk: null, etaWeeks: null, goalKg: null, weekBalance: null, unconfirmed: 0, pendingCount: 0 }))
      .toBe("no weigh-ins yet");
  });
  it("says not losing when gaining", () => {
    expect(formatStatus({ ...base, rateKgWk: 0.1, etaWeeks: null })).toContain("↑0.1/wk · not losing");
  });
  it("pluralizes unconfirmed days", () => {
    expect(formatStatus({ ...base, unconfirmed: 2 })).toMatch(/2 days to confirm$/);
  });
  it("omits zero unconfirmed and shows at goal", () => {
    const s = formatStatus({ ...base, etaWeeks: 0, unconfirmed: 0, weekBalance: -1 });
    expect(s).toContain("at goal");
    expect(s).toMatch(/week -1$/);
  });
  it("asks for weigh-ins when there is no rate", () => {
    expect(formatStatus({ ...base, rateKgWk: null, etaWeeks: null })).toContain("need 7 weigh-ins for a rate");
  });
  it("appends the meals to estimate, singular and plural", () => {
    expect(formatStatus({ ...base, pendingCount: 1 })).toMatch(/ · 1 meal to estimate$/);
    expect(formatStatus({ ...base, pendingCount: 3 })).toMatch(/ · 3 meals to estimate$/);
  });
  it("adds nothing when no meals are pending", () => {
    expect(formatStatus({ ...base, pendingCount: 0 })).not.toContain("to estimate");
  });
});
