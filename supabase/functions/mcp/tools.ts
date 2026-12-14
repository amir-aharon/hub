import { McpServer } from "npm:@modelcontextprotocol/sdk@1.32.2/server/mcp.js";
import { z } from "npm:zod@3.25.76";
import { core, localToday, nut, OWNER_ID } from "../_shared/db.ts";
import { getStatusInput } from "../_shared/queries.ts";
import { formatStatus } from "../_shared/status.ts";
import { isIsoDate, parseWeight } from "../_shared/validate.ts";
import { registerDrumsTools } from "./drums.ts";
import { fail, guard, json, ok, type Result } from "./result.ts";

/** One-line confirmation + the status line, after every write. */
async function done(confirmation: string): Promise<Result> {
  return ok(`${confirmation}\n${formatStatus(await getStatusInput())}`);
}

const dateArg = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "use YYYY-MM-DD");

const SHORTHAND = `The user is on a cut and logs in their own shorthand, e.g.:
- "82.1" → a morning weigh-in (log_weight)
- "shake" → the breakfast protein drink (a known product, log_food)
- "2 bars", "protein pudding" → known protein products (log_food)
- "lunch: schnitzel, rice, salad, a bit of hummus" → a base meal; estimate it (log_food)
- "how much room do I have left?" → get_today
- "yesterday was a deficit day", "tuesday surplus" → tag_day
- "the schnitzel was a small one, lower it" → get_today for the id, then update_food_entry
- the status line mentions "meals to estimate" → call list_pending_food and estimate them (update_food_entry)`;

export function registerTools(server: McpServer) {
  server.registerTool("log_weight", {
    description: `Log a body-weight weigh-in in kg. A bare number like "82.1" or "82,1" from the user is a weigh-in.\n\n${SHORTHAND}`,
    inputSchema: { weight_kg: z.union([z.number(), z.string()]), measured_at: z.string().optional().describe("ISO timestamp; default now") },
  }, guard(async ({ weight_kg, measured_at }) => {
    const w = parseWeight(weight_kg);
    if (!w.ok) return fail(w.error);
    const row: Record<string, unknown> = { user_id: OWNER_ID, weight_kg: w.kg, source: "chat" };
    if (measured_at) row.measured_at = measured_at;
    const { error } = await nut().from("weigh_ins").insert(row);
    if (error) return fail(error.message);
    return done(`logged ${w.kg} kg`);
  }));

  server.registerTool("log_food", {
    description: `Log food eaten. Each item is EITHER a known product by name (with optional servings) OR a free-text description with YOUR estimate.
For base/military-base meals and anything that isn't a known product: estimate from the user's words as a kcal RANGE (kcal_low–kcal_high, be honest about uncertainty) and protein_g. Keep the user's words as the description.
Use a product when the words match a known product name or alias (call manage_product with action "list" if unsure).
The last meal of the day is usually NOT logged; that's expected, don't ask about it.
eaten_on defaults to the user's local today; pass it only when they say it was another day.

${SHORTHAND}`,
    inputSchema: {
      items: z.array(z.union([
        z.object({ product: z.string(), servings: z.number().positive().optional() }),
        z.object({ description: z.string(), kcal_low: z.number().min(0), kcal_high: z.number().min(0), protein_g: z.number().min(0) }),
      ])).min(1),
      eaten_on: dateArg.optional(),
    },
  }, guard(async ({ items, eaten_on }) => {
    const day = eaten_on ?? await localToday();
    const { data: products, error: pe } = await nut().from("products").select("*").eq("user_id", OWNER_ID).eq("active", true);
    if (pe) return fail(pe.message);
    const find = (name: string) => {
      const n = name.trim().toLowerCase();
      return (products ?? []).find((p) => p.name.toLowerCase() === n || (p.aliases ?? []).some((a: string) => a.toLowerCase() === n));
    };
    const rows: Record<string, unknown>[] = [];
    for (const it of items) {
      if ("product" in it) {
        const p = find(it.product);
        if (!p) {
          const names = (products ?? []).map((x) => x.name).join(", ") || "(none yet)";
          return fail(`unknown product "${it.product}". Known products: ${names}. Nothing was logged. Log it as a description with an estimate, or add it with manage_product.`);
        }
        const s = it.servings ?? 1;
        const kcal = Number(p.kcal_per_serving) * s;
        rows.push({ user_id: OWNER_ID, eaten_on: day, description: s === 1 ? p.name : `${s} × ${p.name}`, product_id: p.id, servings: s,
          kcal_low: kcal, kcal_high: kcal, protein_g: Number(p.protein_g_per_serving) * s, kind: "product" });
      } else {
        if (it.kcal_low > it.kcal_high) return fail("kcal_low must be ≤ kcal_high. Nothing was logged.");
        rows.push({ user_id: OWNER_ID, eaten_on: day, description: it.description, servings: 1,
          kcal_low: it.kcal_low, kcal_high: it.kcal_high, protein_g: it.protein_g, kind: "estimate" });
      }
    }
    const { error } = await nut().from("food_entries").insert(rows);
    if (error) return fail(error.message);
    const kl = rows.reduce((a, r) => a + Number(r.kcal_low), 0);
    const kh = rows.reduce((a, r) => a + Number(r.kcal_high), 0);
    const pr = rows.reduce((a, r) => a + Number(r.protein_g), 0);
    const { data: t } = await nut().from("today").select("*").eq("user_id", OWNER_ID).maybeSingle();
    let room = "";
    if (t && day === t.day && t.space_left !== null) {
      const left = Math.round(t.space_left), lo = Math.round(t.space_left_low), hi = Math.round(t.space_left_high);
      room = left >= 0
        ? ` · room left today ~${left} (${lo}–${hi})`
        : ` · over today's budget by ~${-left} (${Math.max(0, -hi)}–${-lo})`;
      room += ` · protein ${Math.round(t.protein_g)}/${t.protein_target ?? "?"} g`;
    }
    return done(`logged ${rows.length} item(s) on ${day}: ${kl === kh ? kl : `${kl}–${kh}`} kcal, ${pr} g protein${room}`);
  }));

  server.registerTool("update_food_entry", {
    description: "Correct a logged food entry (get ids from get_today or get_week). Only pass fields to change. A pending entry (a meal to estimate, from list_pending_food) needs kcal_low, kcal_high and protein_g together; it becomes an estimate.",
    inputSchema: {
      id: z.number().int(),
      description: z.string().optional(),
      kcal_low: z.number().min(0).optional(),
      kcal_high: z.number().min(0).optional(),
      protein_g: z.number().min(0).optional(),
      eaten_on: dateArg.optional(),
    },
  }, guard(async ({ id, ...patch }) => {
    const clean = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined));
    if (Object.keys(clean).length === 0) return fail("nothing to change");
    const { data: cur, error: ce } = await nut().from("food_entries").select("kind").eq("user_id", OWNER_ID).eq("id", id).maybeSingle();
    if (ce) return fail(ce.message);
    if (!cur) return fail(`no food entry with id ${id}`);
    if (cur.kind === "pending") {
      if (clean.kcal_low === undefined || clean.kcal_high === undefined || clean.protein_g === undefined) {
        return fail("a meal to estimate needs kcal_low, kcal_high and protein_g together");
      }
      if ((clean.kcal_low as number) > (clean.kcal_high as number)) return fail("kcal_low must be ≤ kcal_high");
      clean.kind = "estimate";
    }
    const { data, error } = await nut().from("food_entries").update(clean).eq("user_id", OWNER_ID).eq("id", id).select("id");
    if (error) return fail(error.message);
    if (!data?.length) return fail(`no food entry with id ${id}`);
    return done(`updated entry ${id}`);
  }));

  server.registerTool("list_pending_food", {
    description: "Meals Amir logged in the app without numbers (kind 'pending'), oldest first. Estimate each from its description as a kcal range plus protein_g, and save it with update_food_entry (kcal_low, kcal_high, protein_g together).",
    inputSchema: {},
  }, guard(async () => {
    const { data, error } = await nut().from("food_entries").select("id,eaten_on,description")
      .eq("user_id", OWNER_ID).eq("kind", "pending").order("eaten_on").order("logged_at");
    if (error) return fail(error.message);
    return json(data);
  }));

  server.registerTool("delete_food_entry", {
    description: "Delete a logged food entry by id.",
    inputSchema: { id: z.number().int() },
  }, guard(async ({ id }) => {
    const { data, error } = await nut().from("food_entries").delete().eq("user_id", OWNER_ID).eq("id", id).select("id");
    if (error) return fail(error.message);
    if (!data?.length) return fail(`no food entry with id ${id}`);
    return done(`deleted entry ${id}`);
  }));

  server.registerTool("tag_day", {
    description: `Confirm a day as deficit, even or surplus. The user's tag always overrides the computed (provisional) status. Tagging a day again replaces the old tag.
Resolve "yesterday" / "tuesday" to a YYYY-MM-DD date in the user's timezone (call get_today to see today's local date) before calling.`,
    inputSchema: { day: dateArg, status: z.enum(["deficit", "even", "surplus"]), note: z.string().optional() },
  }, guard(async ({ day, status, note }) => {
    const { error } = await nut().from("day_tags").upsert({ user_id: OWNER_ID, day, status, note: note ?? null }, { onConflict: "user_id,day" });
    if (error) return fail(error.message);
    return done(`${day} tagged ${status}`);
  }));

  server.registerTool("manage_product", {
    description: "List, add, update or deactivate known products (exact-nutrition items like the breakfast shake and protein bars). Values are per serving.",
    inputSchema: {
      action: z.enum(["list", "add", "update", "deactivate"]),
      name: z.string().optional(),
      aliases: z.array(z.string()).optional(),
      kcal_per_serving: z.number().min(0).optional(),
      protein_g_per_serving: z.number().min(0).optional(),
    },
  }, guard(async ({ action, name, aliases, kcal_per_serving, protein_g_per_serving }) => {
    if (action === "list") {
      const { data, error } = await nut().from("products").select("id,name,aliases,kcal_per_serving,protein_g_per_serving,active")
        .eq("user_id", OWNER_ID).order("name");
      if (error) return fail(error.message);
      return json(data);
    }
    if (!name) return fail("name is required");
    if (action === "add") {
      if (kcal_per_serving === undefined || protein_g_per_serving === undefined) return fail("kcal_per_serving and protein_g_per_serving are required");
      const { error } = await nut().from("products").upsert({ user_id: OWNER_ID, name, aliases: aliases ?? [], kcal_per_serving, protein_g_per_serving, active: true }, { onConflict: "user_id,name" });
      return error ? fail(error.message) : ok(`product "${name}" saved`);
    }
    const patch: Record<string, unknown> = action === "deactivate" ? { active: false } : Object.fromEntries(
      Object.entries({ aliases, kcal_per_serving, protein_g_per_serving }).filter(([, v]) => v !== undefined));
    const { data, error } = await nut().from("products").update(patch).eq("user_id", OWNER_ID).eq("name", name).select("id");
    if (error) return fail(error.message);
    if (!data?.length) return fail(`no product named "${name}"`);
    return ok(`product "${name}" ${action === "deactivate" ? "deactivated" : "updated"}`);
  }));

  server.registerTool("set_target", {
    description: `Set a target. Targets are versioned: a new value applies from valid_from (default local today) and past days keep the old one.
Keys: goal_weight_kg, target_rate_kg_per_week (POSITIVE kg lost per week, e.g. 0.6), kcal_budget_daily, protein_g_daily, pace_tolerance_kg_per_week (how far the weekly rate may drift from target, either way, before the budget hint appears; default 0.25).`,
    inputSchema: {
      key: z.enum(["goal_weight_kg", "target_rate_kg_per_week", "kcal_budget_daily", "protein_g_daily", "pace_tolerance_kg_per_week"]),
      value: z.number(),
      valid_from: dateArg.optional(),
    },
  }, guard(async ({ key, value, valid_from }) => {
    const from = valid_from ?? await localToday();
    const { error } = await core().from("targets").upsert({ user_id: OWNER_ID, key, value, valid_from: from }, { onConflict: "user_id,key,valid_from" });
    if (error) return fail(error.message);
    return done(`${key} = ${value} from ${from}`);
  }));

  server.registerTool("set_setting", {
    description: "Set a setting: timezone (IANA, e.g. Asia/Jerusalem), week_starts_on (0=Sunday … 6=Saturday), cut_start_date (YYYY-MM-DD; where the goal-pace line starts).",
    inputSchema: { key: z.enum(["timezone", "week_starts_on", "cut_start_date"]), value: z.string() },
  }, guard(async ({ key, value }) => {
    if (key === "timezone") {
      try { new Intl.DateTimeFormat("en", { timeZone: value }); } catch { return fail(`unknown timezone "${value}"`); }
    }
    if (key === "week_starts_on" && !/^[0-6]$/.test(value)) return fail("week_starts_on must be 0–6");
    if (key === "cut_start_date" && !isIsoDate(value)) return fail("cut_start_date must be YYYY-MM-DD");
    const { error } = await core().from("settings").upsert({ user_id: OWNER_ID, key, value, updated_at: new Date().toISOString() }, { onConflict: "user_id,key" });
    if (error) return fail(error.message);
    return ok(`${key} = ${value}`);
  }));

  server.registerTool("get_today", {
    description: "Today's state: local date, budget, estimated intake (range), room left, protein vs target, today's food entries with ids, and active warnings. Use for \"how much room do I have left?\".",
    inputSchema: {},
  }, guard(async () => {
    const { data: today, error } = await nut().from("today").select("*").eq("user_id", OWNER_ID).maybeSingle();
    if (error) return fail(error.message);
    const day = today?.day ?? await localToday();
    const { data: entries } = await nut().from("food_entries").select("id,description,kcal_low,kcal_high,protein_g,kind")
      .eq("user_id", OWNER_ID).eq("eaten_on", day).order("logged_at");
    const { data: warnings } = await nut().from("warnings").select("priority,text").eq("user_id", OWNER_ID).order("priority");
    return json({ today: today ?? { day, note: "no targets set yet: use set_target" }, entries, warnings, status: formatStatus(await getStatusInput()) });
  }));

  server.registerTool("get_progress", {
    description: "Weight progress: latest weight, 7-day average, rate (kg/week, negative = losing), ETA in weeks to goal, target pace, budget hint, and the last 21 daily weights.",
    inputSchema: {},
  }, guard(async () => {
    const { data: progress, error } = await nut().from("progress").select("*").eq("user_id", OWNER_ID).maybeSingle();
    if (error) return fail(error.message);
    const { data: weights } = await nut().from("weight_daily").select("day,weight_kg,avg_7d").eq("user_id", OWNER_ID).order("day", { ascending: false }).limit(21);
    return json({ progress, weights, status: formatStatus(await getStatusInput()) });
  }));

  server.registerTool("get_week", {
    description: "A week's days (status, provisional or confirmed, intake, protein, food entries with ids) and its balance (deficit days − surplus days). Default: the current week.",
    inputSchema: { week_start: dateArg.optional() },
  }, guard(async ({ week_start }) => {
    let ws = week_start;
    if (!ws) {
      const { data, error } = await core().rpc("week_start", { p_user: OWNER_ID, p_day: await localToday() });
      if (error) return fail(error.message);
      ws = data as string;
    }
    const end = new Date(Date.parse(ws + "T00:00:00Z") + 6 * 86400000).toISOString().slice(0, 10);
    const [{ data: balance }, { data: days }, { data: entries }] = await Promise.all([
      nut().from("week_balance").select("*").eq("user_id", OWNER_ID).eq("week_start", ws).maybeSingle(),
      nut().from("daily_summary").select("*").eq("user_id", OWNER_ID).gte("day", ws).lte("day", end).order("day"),
      nut().from("food_entries").select("id,eaten_on,kind,description,kcal_low,kcal_high,protein_g").eq("user_id", OWNER_ID).gte("eaten_on", ws).lte("eaten_on", end).order("logged_at"),
    ]);
    return json({ week_start: ws, balance, days, entries });
  }));

  registerDrumsTools(server);
}
