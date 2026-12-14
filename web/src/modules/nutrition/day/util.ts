// Day-view display helpers. Numbers come from the views; these only format and diff entries.
import { num } from '../../../lib/format'
import type { FoodEntry, Status } from '../queries'
import type { LocalChange } from '../useDay'

export const GREEN = '#30D158'
export const ORANGE = '#FF9F0A'
export const CYAN = '#64D2FF'
export const T2 = 'rgba(235,235,245,.6)'

export const STATUS_COLOR: Record<Status, string> = { deficit: GREEN, even: T2, surplus: ORANGE }

/** 1160 -> "1,160" */
export const fmt = (n: number) => Math.round(n).toLocaleString('en-US')

const WEEKDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const d = (iso: string) => new Date(`${iso}T00:00:00Z`)

/** "Saturday" */
export const weekday = (iso: string) => WEEKDAY[d(iso).getUTCDay()]
/** "Saturday, Dec 12" */
export const longDate = (iso: string) => `${weekday(iso)}, ${MONTH[d(iso).getUTCMonth()]} ${d(iso).getUTCDate()}`
/** "Sat, Dec 12" */
export const shortDay = (iso: string) => `${weekday(iso).slice(0, 3)}, ${MONTH[d(iso).getUTCMonth()]} ${d(iso).getUTCDate()}`

/** Clock time ("13:15") of an instant in the user's timezone (the device's when unknown). */
export function clock(at: Date | string, tz: string | null): string {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz ?? undefined,
      hour: 'numeric',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(new Date(at))
    const h = parts.find((p) => p.type === 'hour')?.value ?? ''
    const m = parts.find((p) => p.type === 'minute')?.value ?? ''
    return `${Number(h)}:${m}`
  } catch {
    return ''
  }
}

export type EntryNums = { lo: number; hi: number; protein: number; pending: boolean }

export function entryNums(e: FoodEntry): EntryNums {
  if (e.kind === 'pending') return { lo: 0, hi: 0, protein: 0, pending: true }
  return { lo: num(e.kcal_low) ?? 0, hi: num(e.kcal_high) ?? 0, protein: num(e.protein_g) ?? 0, pending: false }
}

export const ZERO: LocalChange = { kcalLo: 0, kcalHi: 0, protein: 0, pending: 0 }

export function addChange(a: LocalChange, b: LocalChange): LocalChange {
  return { kcalLo: a.kcalLo + b.kcalLo, kcalHi: a.kcalHi + b.kcalHi, protein: a.protein + b.protein, pending: a.pending + b.pending }
}

/** What an entry adds to the day's totals (sign -1 to take it away). */
export function changeOf(n: EntryNums, sign = 1): LocalChange {
  if (n.pending) return { kcalLo: 0, kcalHi: 0, protein: 0, pending: sign }
  return { kcalLo: sign * n.lo, kcalHi: sign * n.hi, protein: sign * n.protein, pending: 0 }
}

/** "1 meal to estimate · not counted yet" / "2 meals …" */
export const pendingText = (n: number) => `${n} ${n === 1 ? 'meal' : 'meals'} to estimate · not counted yet`

/** A product entry's name without its "3 × " prefix. */
export const productName = (description: string) => description.replace(/^\d+(?:[.,]\d+)?\s*×\s*/, '')
