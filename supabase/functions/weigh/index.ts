// POST { "weight": "82,1" } with header x-hub-token: WEIGH_TOKEN → text/plain status line.
import { tokenMatches } from "../_shared/auth.ts";
import { parseWeight } from "../_shared/validate.ts";
import { nut, OWNER_ID } from "../_shared/db.ts";
import { getStatusInput } from "../_shared/queries.ts";
import { formatStatus } from "../_shared/status.ts";

const text = (body: string, status = 200) =>
  new Response(body, { status, headers: { "content-type": "text/plain; charset=utf-8" } });

Deno.serve(async (req) => {
  if (!tokenMatches(req.headers.get("x-hub-token"), Deno.env.get("WEIGH_TOKEN"))) return new Response(null, { status: 401 });
  if (req.method !== "POST") return text("use POST", 405);

  let raw: unknown;
  const body = await req.text();
  try {
    const j = JSON.parse(body);
    raw = typeof j === "object" && j !== null ? (j as Record<string, unknown>).weight : j;
  } catch {
    raw = body;
  }
  const w = parseWeight(raw);
  if (!w.ok) return text(w.error, 400);

  const { error } = await nut().from("weigh_ins").insert({ user_id: OWNER_ID, weight_kg: w.kg, source: "shortcut" });
  if (error) return text(`could not save: ${error.message}`, 500);
  return text(formatStatus(await getStatusInput()));
});
