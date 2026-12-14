import { describe, expect, it } from "vitest";
import { formatDrumsStatus, friendlyDb, matchByName, matchStep } from "../../supabase/functions/_shared/drums.ts";

const named = (...names: string[]) => names.map((name, i) => ({ id: i + 1, name }));
const matched = (items: { id: number; name: string }[], ref: string | number) => {
  const r = matchByName(items, ref);
  return r.ok ? r.item.name : r.error;
};

describe("matchByName", () => {
  it("prefers an exact name over a substring", () => {
    expect(matched(named("Triplets", "Triplets fast"), "triplets")).toBe("Triplets");
  });
  it("matches a unique substring and word prefixes", () => {
    const skills = named("Half-time shuffle", "Singles 16ths");
    expect(matched(skills, "shuffle")).toBe("Half-time shuffle");
    expect(matched(skills, "half sh")).toBe("Half-time shuffle");
  });
  it("asks which one when the name is ambiguous", () => {
    expect(matched(named("Triplet coordination", "Coord linear"), "co"))
      .toBe('"co" matches several: Triplet coordination, Coord linear. Which one?');
  });
  it("lists the options when nothing matches", () => {
    expect(matched(named("Singles", "Doubles"), "paradiddle")).toBe('no match for "paradiddle". Options: Singles, Doubles');
    expect(matched([], "x")).toBe('no match for "x". Options: none');
    expect(matched(named("Singles"), "  ")).toContain("no match");
  });
  it("matches an id, as a number or a numeric string", () => {
    const skills = named("Singles", "Doubles");
    expect(matched(skills, 2)).toBe("Doubles");
    expect(matched(skills, "2")).toBe("Doubles");
    expect(matched(skills, 9)).toContain("no match");
  });
});

describe("matchStep", () => {
  const steps = [
    { id: 11, position: 1, title: "snare triplets" },
    { id: 12, position: 2, title: "accent on 1" },
    { id: 13, position: 3, title: "random accents" },
  ];
  const step = (ref: string | number, list = steps) => {
    const r = matchStep(list, ref);
    return r.ok ? r.step : r.error;
  };
  it("matches a number or numeric string by position", () => {
    expect(step(3)).toEqual(steps[2]);
    expect(step("3")).toEqual(steps[2]);
  });
  it("matches by title", () => {
    expect(step("accent on")).toEqual(steps[1]);
    expect(step("accent")).toBe('"accent" matches several: accent on 1, random accents. Which one?');
  });
  it("says which steps exist when the number is out of range", () => {
    expect(step(9)).toBe("no step 9. This skill has steps 1–3");
  });
  it("says when there are no steps", () => {
    expect(step("1", [])).toBe("this skill has no steps yet");
  });
});

describe("formatDrumsStatus", () => {
  const base: Parameters<typeof formatDrumsStatus>[0] = {
    skill: "Triplet coordination", stepPosition: 3, minutes: 20, playedOn: "2026-12-14", today: "2026-12-14",
    hitsToday: ["coordination"], review: { due: false, dueOn: "2026-12-25" },
  };
  it("formats today's line", () => {
    expect(formatDrumsStatus(base)).toBe("Triplet coordination · step 3 · 20 min · coord ✓ today · review opens Dec 25");
  });
  it("adds the date for a past day", () => {
    expect(formatDrumsStatus({ ...base, playedOn: "2026-12-11" })).toContain("20 min · for Dec 11 · ");
  });
  it("covers no cycle, a due review, no step and no hits", () => {
    expect(formatDrumsStatus({ ...base, review: null })).toMatch(/pick your first skills in the site$/);
    expect(formatDrumsStatus({ ...base, review: { due: true, dueOn: "2026-12-25" } })).toMatch(/review is due$/);
    expect(formatDrumsStatus({ ...base, stepPosition: null, hitsToday: [] }))
      .toBe("Triplet coordination · no step · 20 min · review opens Dec 25");
  });
  it("lists today's categories in a fixed order", () => {
    expect(formatDrumsStatus({ ...base, hitsToday: ["time_feel", "technique"] })).toContain("tech time ✓ today");
  });
});

describe("friendlyDb", () => {
  it("drops the prefix and capitalises", () => {
    expect(friendlyDb("drums: step required for an active skill")).toBe("Step required for an active skill");
  });
});
