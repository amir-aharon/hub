export type WeightResult = { ok: true; kg: number } | { ok: false; error: string };

/** Accepts numbers or numeric strings ("82,1" ok). Valid range 30–250 kg. */
export function parseWeight(input: unknown): WeightResult {
  const n = typeof input === "number" ? input : typeof input === "string" ? Number(input.trim().replace(",", ".")) : NaN;
  if (!Number.isFinite(n)) return { ok: false, error: `weight must be a number (got ${JSON.stringify(input)})` };
  if (n < 30 || n > 250) return { ok: false, error: `weight must be between 30 and 250 kg (got ${n})` };
  return { ok: true, kg: Math.round(n * 10) / 10 };
}

export function isIsoDate(s: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + "T00:00:00Z"));
}
