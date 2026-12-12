import { describe, expect, it } from "vitest";
import { isIsoDate, parseWeight } from "../../supabase/functions/_shared/validate.ts";

describe("parseWeight", () => {
  it("accepts comma decimals", () => expect(parseWeight("82,1")).toEqual({ ok: true, kg: 82.1 }));
  it("accepts numbers", () => expect(parseWeight(73.4)).toEqual({ ok: true, kg: 73.4 }));
  it.each([821, 8.21, "821"])("rejects typo %s", (v) => {
    const r = parseWeight(v);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("between 30 and 250");
  });
  it("rejects non-numbers", () => expect(parseWeight("abc").ok).toBe(false));
  it("rejects empty", () => expect(parseWeight("").ok).toBe(false));
});

describe("isIsoDate", () => {
  it("accepts YYYY-MM-DD", () => expect(isIsoDate("2026-12-08")).toBe(true));
  it("rejects other formats", () => expect(isIsoDate("08/12/2026")).toBe(false));
});
