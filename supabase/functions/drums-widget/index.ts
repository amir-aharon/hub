// GET with header x-hub-token: WIDGET_TOKEN → JSON DrumsWidgetPayload. Read-only.
import { tokenMatches } from "../_shared/auth.ts";
import { drm, localToday, OWNER_ID } from "../_shared/db.ts";

const DAYS = 21;
const CATS = [
  { category: "technique", short: "Tech" },
  { category: "coordination", short: "Coord" },
  { category: "time_feel", short: "Time" },
] as const;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export type DrumsWidgetPayload = {
  rows: { category: string; short: "Tech" | "Coord" | "Time"; days: boolean[] }[];
  review: string | null;
};

function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function short(iso: string): string {
  const [, m, d] = iso.split("-").map(Number);
  return `${MONTHS[m - 1]} ${d}`;
}

function range(a: string, b: string): string {
  return a.slice(5, 7) === b.slice(5, 7) ? `${short(a)}–${Number(b.slice(8))}` : `${short(a)}–${short(b)}`;
}

async function payload(): Promise<DrumsWidgetPayload> {
  const today = await localToday();
  const from = addDays(today, -(DAYS - 1));
  const { data: days, error: e1 } = await drm().from("category_days").select("day,category,hit")
    .eq("user_id", OWNER_ID).gte("day", from).lte("day", today);
  if (e1) throw e1;
  const hit = new Set((days ?? []).filter((d: { hit: boolean }) => d.hit)
    .map((d: { day: string; category: string }) => `${d.category}|${d.day}`));
  const dates = Array.from({ length: DAYS }, (_, i) => addDays(from, i));
  const rows = CATS.map((c) => ({ ...c, days: dates.map((d) => hit.has(`${c.category}|${d}`)) }));

  const { data: oc, error: e2 } = await drm().from("open_cycle").select("due,weekend_start,weekend_end")
    .eq("user_id", OWNER_ID).maybeSingle();
  if (e2) throw e2;
  let review: string | null = null;
  if (!oc) review = "pick your first skills";
  else if (oc.due) review = `review weekend: ${range(oc.weekend_start, oc.weekend_end)}`;
  return { rows, review };
}

Deno.serve(async (req) => {
  if (!tokenMatches(req.headers.get("x-hub-token"), Deno.env.get("WIDGET_TOKEN"))) return new Response(null, { status: 401 });
  try {
    return Response.json(await payload());
  } catch (e) {
    return Response.json({ error: String((e as Error).message ?? e) }, { status: 500 });
  }
});
