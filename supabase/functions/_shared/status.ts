export type StatusInput = {
  latestWeight: number | null;
  currentAvg: number | null;
  rateKgWk: number | null;
  etaWeeks: number | null;
  goalKg: number | null;
  weekBalance: number | null;
  unconfirmed: number;
  /** All pending (meal to estimate) entries, any day. */
  pendingCount: number;
};

const fmt1 = (n: number) => (Math.round(n * 10) / 10).toFixed(1);
const fmtKg = (n: number) => String(Math.round(n * 10) / 10);

export function formatRate(rate: number | null): string {
  if (rate === null) return "need 7 weigh-ins for a rate";
  if (rate < 0) return `↓${fmt1(-rate)}/wk`;
  if (rate > 0) return `↑${fmt1(rate)}/wk`;
  return "→0.0/wk";
}

export function formatEta(rate: number | null, eta: number | null, goal: number | null): string | null {
  if (eta === 0) return "at goal";
  if (eta !== null && goal !== null) return `~${Math.ceil(eta)} wks to ${fmtKg(goal)}`;
  if (rate !== null) return "not losing";
  return null;
}

/** "82.1 · avg 82.4 · ↓0.6/wk · ~11 wks to 76 · week +3 · 1 day to confirm" */
export function formatStatus(s: StatusInput): string {
  const parts: string[] = [];
  if (s.latestWeight === null) {
    parts.push("no weigh-ins yet");
  } else {
    parts.push(fmt1(s.latestWeight));
    if (s.currentAvg !== null) parts.push(`avg ${fmt1(s.currentAvg)}`);
    parts.push(formatRate(s.rateKgWk));
    const eta = formatEta(s.rateKgWk, s.etaWeeks, s.goalKg);
    if (eta) parts.push(eta);
  }
  if (s.weekBalance !== null) parts.push(`week ${s.weekBalance > 0 ? "+" : ""}${s.weekBalance}`);
  if (s.unconfirmed > 0) parts.push(`${s.unconfirmed} ${s.unconfirmed === 1 ? "day" : "days"} to confirm`);
  if (s.pendingCount > 0) parts.push(`${s.pendingCount} ${s.pendingCount === 1 ? "meal" : "meals"} to estimate`);
  return parts.join(" · ");
}
