// GET with header x-hub-token: WIDGET_TOKEN → JSON WidgetPayload. Read-only.
import { tokenMatches } from "../_shared/auth.ts";
import { getWidgetPayload } from "../_shared/queries.ts";

Deno.serve(async (req) => {
  if (!tokenMatches(req.headers.get("x-hub-token"), Deno.env.get("WIDGET_TOKEN"))) return new Response(null, { status: 401 });
  try {
    return Response.json(await getWidgetPayload());
  } catch (e) {
    return Response.json({ error: String((e as Error).message ?? e) }, { status: 500 });
  }
});
