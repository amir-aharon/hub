import { core, nut, OWNER_ID, localToday } from "./db.ts";
import type { StatusInput } from "./status.ts";

const num = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));

async function currentWeek() {
  const today = await localToday();
  const { data: ws, error: e1 } = await core().rpc("week_start", { p_user: OWNER_ID, p_day: today });
  if (e1) throw e1;
  const { data, error } = await nut().from("week_balance").select("*")
    .eq("user_id", OWNER_ID).eq("week_start", ws).maybeSingle();
  if (error) throw error;
  return data;
}

export async function getStatusInput(): Promise<StatusInput> {
  const { data: p, error } = await nut().from("progress").select("*").eq("user_id", OWNER_ID).maybeSingle();
  if (error) throw error;
  const w = await currentWeek();
  const { count, error: pe } = await nut().from("food_entries").select("id", { count: "exact", head: true })
    .eq("user_id", OWNER_ID).eq("kind", "pending");
  if (pe) throw pe;
  return {
    latestWeight: num(p?.latest_weight),
    currentAvg: num(p?.current_avg),
    rateKgWk: num(p?.rate_kg_wk),
    etaWeeks: num(p?.eta_weeks),
    goalKg: num(p?.goal_kg),
    weekBalance: num(w?.balance),
    unconfirmed: Number(w?.unconfirmed ?? 0),
    pendingCount: count ?? 0,
  };
}

export type WidgetPayload = StatusInput & {
  proteinG: number;
  proteinTarget: number | null;
  spaceLeft: number | null;
  topWarning: string | null;
  warnings: string[];
};

export async function getWidgetPayload(): Promise<WidgetPayload> {
  const status = await getStatusInput();
  const { data: t, error: e1 } = await nut().from("today").select("*").eq("user_id", OWNER_ID).maybeSingle();
  if (e1) throw e1;
  const { data: ws, error: e2 } = await nut().from("warnings").select("priority,text")
    .eq("user_id", OWNER_ID).order("priority");
  if (e2) throw e2;
  const warnings = (ws ?? []).map((w: { text: string }) => w.text);
  return {
    ...status,
    proteinG: Number(t?.protein_g ?? 0),
    proteinTarget: num(t?.protein_target),
    spaceLeft: num(t?.space_left),
    topWarning: warnings[0] ?? null,
    warnings,
  };
}
