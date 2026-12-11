import { describe, expect, it } from "vitest";
import { tokenMatches } from "../../supabase/functions/_shared/auth.ts";

describe("tokenMatches", () => {
  it("matches equal tokens", () => expect(tokenMatches("abc", "abc")).toBe(true));
  it("rejects different tokens", () => expect(tokenMatches("abc", "abd")).toBe(false));
  it("rejects prefixes", () => expect(tokenMatches("ab", "abc")).toBe(false));
  it("rejects missing values", () => {
    expect(tokenMatches(null, "abc")).toBe(false);
    expect(tokenMatches("", "abc")).toBe(false);
    expect(tokenMatches("abc", undefined)).toBe(false);
    expect(tokenMatches("", "")).toBe(false);
  });
});
