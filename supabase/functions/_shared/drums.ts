// Pure helpers for the drums chat tools: forgiving name matching and the one-line status.

export type Named = { id: number; name: string };
type Match<K extends string, T> = ({ ok: true } & { [P in K]: T }) | { ok: false; error: string };

const list = (names: string[]) => names.join(", ");

export function matchByName<T extends Named>(items: T[], ref: string | number): Match<"item", T> {
  const pick = (found: T[]): Match<"item", T> | null => {
    if (found.length === 1) return { ok: true, item: found[0] };
    if (found.length > 1) {
      return { ok: false, error: `"${ref}" matches several: ${list(found.map((i) => i.name))}. Which one?` };
    }
    return null;
  };
  const none = { ok: false as const, error: `no match for "${ref}". Options: ${list(items.map((i) => i.name)) || "none"}` };

  if (typeof ref === "number") return pick(items.filter((i) => i.id === ref)) ?? none;

  const q = ref.trim().toLowerCase();
  if (!q) return none;
  const exact = items.filter((i) => i.name.trim().toLowerCase() === q);
  if (exact.length) return pick(exact)!;
  if (/^\d+$/.test(q)) {
    const byId = pick(items.filter((i) => i.id === Number(q)));
    if (byId) return byId;
  }
  const sub = items.filter((i) => i.name.toLowerCase().includes(q));
  if (sub.length) return pick(sub)!;
  const words = q.split(/\s+/);
  const prefix = items.filter((i) => {
    const nameWords = i.name.toLowerCase().split(/[\s\-–—/·,]+/);
    return words.every((w) => nameWords.some((n) => n.startsWith(w)));
  });
  return pick(prefix) ?? none;
}

export type StepLite = { id: number; position: number; title: string };

export function matchStep(steps: StepLite[], ref: string | number): Match<"step", StepLite> {
  if (steps.length === 0) return { ok: false, error: "this skill has no steps yet" };
  const n = typeof ref === "number" ? ref : /^\s*\d+\s*$/.test(ref) ? Number(ref) : null;
  if (n !== null) {
    const step = steps.find((s) => s.position === n);
    return step ? { ok: true, step } : { ok: false, error: `no step ${n}. This skill has steps 1–${steps.length}` };
  }
  const r = matchByName(steps.map((s) => ({ ...s, name: s.title })), ref);
  if (!r.ok) return r;
  const { name: _name, ...step } = r.item;
  return { ok: true, step };
}

export type Category = "technique" | "coordination" | "time_feel";
const SHORT: [Category, string][] = [["technique", "tech"], ["coordination", "coord"], ["time_feel", "time"]];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export const shortDate = (iso: string) => {
  const [, m, d] = iso.split("-").map(Number);
  return `${MONTHS[m - 1]} ${d}`;
};

export function formatDrumsStatus(i: {
  skill: string;
  stepPosition: number | null;
  minutes: number;
  playedOn: string;
  today: string;
  hitsToday: Category[];
  review: { due: boolean; dueOn: string } | null;
}): string {
  const parts = [i.skill, i.stepPosition == null ? "no step" : `step ${i.stepPosition}`, `${i.minutes} min`];
  if (i.playedOn !== i.today) parts.push(`for ${shortDate(i.playedOn)}`);
  const hit = SHORT.filter(([c]) => i.hitsToday.includes(c)).map(([, s]) => s);
  if (hit.length) parts.push(`${hit.join(" ")} ✓ today`);
  parts.push(
    i.review == null
      ? "pick your first skills in the site"
      : i.review.due
        ? "review is due"
        : `review opens ${shortDate(i.review.dueOn)}`,
  );
  return parts.join(" · ");
}

export function friendlyDb(msg: string): string {
  const s = msg.replace(/^drums:\s*/, "");
  return s.charAt(0).toUpperCase() + s.slice(1);
}
