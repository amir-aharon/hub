import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const script = (name: string) => readFileSync(new URL(`../../widget/${name}`, import.meta.url), "utf8");

describe("Scriptable widgets open their own module", () => {
  it("nutrition widget opens /nutrition (/ now opens the last used module)", () => {
    expect(script("hub-widget.js")).toContain('w.url = "https://hub.amiraharon.com/nutrition"');
  });
  it("drums widget opens /drums", () => {
    expect(script("drums-widget.js")).toContain('w.url = "https://hub.amiraharon.com/drums"');
  });
});
