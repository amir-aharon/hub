// Display formatting only. KPIs come from the views; nothing here recomputes them.
// Rate/ETA wording mirrors supabase/functions/_shared/status.ts.

/** Coerce a view value (number, numeric-as-string, or null) to a number or null. */
export function num(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? n : null
}

/** 82.4 -> "82.4", 76 -> "76", null -> "–" */
export function kg(v: unknown, digits = 1): string {
  const n = num(v)
  if (n === null) return '–'
  return Number.isInteger(n) ? String(n) : n.toFixed(digits)
}

/** Integer kcal/gram display. */
export function int(v: unknown): string {
  const n = num(v)
  return n === null ? '–' : String(Math.round(n))
}

/** Signed integer: +3, -1, 0 */
export function signed(v: unknown): string {
  const n = num(v)
  if (n === null) return '–'
  const r = Math.round(n)
  return r > 0 ? `+${r}` : String(r)
}

export const NO_WEIGH_INS = 'no weigh-ins yet'

/** Observed rate (signed, negative = losing): "↓0.6/wk", "↑0.2/wk", or the "need 7" hint when null. */
export function formatRate(rate: unknown): string {
  const r = num(rate)
  if (r === null) return 'need 7 weigh-ins for a rate'
  const mag = Math.abs(r).toFixed(1)
  if (r < 0) return `↓${mag}/wk`
  if (r > 0) return `↑${mag}/wk`
  return `→${mag}/wk`
}

/**
 * ETA: "~11 wks to 76" (rounded up), "at goal" when 0, "not losing" when there's a rate but no ETA.
 * Returns null when there's nothing to say (no rate and no ETA).
 */
export function formatEta(eta: unknown, rate: unknown, goal: unknown): string | null {
  const e = num(eta)
  if (e !== null) {
    if (e <= 0) return 'at goal'
    const wks = Math.ceil(e)
    const goalTxt = num(goal) === null ? 'goal' : kg(goal)
    return `~${wks} ${wks === 1 ? 'wk' : 'wks'} to ${goalTxt}`
  }
  if (num(rate) !== null) return 'not losing'
  return null
}

export type DayStatus = 'deficit' | 'even' | 'surplus'

/** Confirmed statuses render bare; provisional ones get the "~ " prefix. */
export function formatDayStatus(status: string | null | undefined, confirmed: boolean | null | undefined): string {
  if (!status) return '–'
  return confirmed ? status : `~ ${status}`
}

// ---- dates (ISO YYYY-MM-DD local dates from the DB; do arithmetic in UTC to avoid TZ shifts) ----

export function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

export function dayIndex(iso: string): number {
  return Math.round(Date.parse(`${iso}T00:00:00Z`) / 86_400_000)
}

export function fromDayIndex(i: number): string {
  return new Date(i * 86_400_000).toISOString().slice(0, 10)
}

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function weekdayInitial(iso: string): string {
  return WEEKDAY_SHORT[new Date(`${iso}T00:00:00Z`).getUTCDay()][0]
}

export function weekdayShort(iso: string): string {
  return WEEKDAY_SHORT[new Date(`${iso}T00:00:00Z`).getUTCDay()]
}

/** "Dec 8" */
export function shortDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`)
  return `${MONTH_SHORT[d.getUTCMonth()]} ${d.getUTCDate()}`
}
