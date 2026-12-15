import type { PoolSkill } from './queries'

export type Category = 'technique' | 'coordination' | 'time_feel'
export type SkillState = 'backlog' | 'in_progress' | 'done' | 'passed_on'
export type Outcome = 'done' | 'extended' | 'backlog'

export const CATEGORIES: { id: Category; label: string; short: string }[] = [
  { id: 'technique', label: 'Technique', short: 'Tech' },
  { id: 'coordination', label: 'Coordination', short: 'Coord' },
  { id: 'time_feel', label: 'Time & feel', short: 'Time' },
]

export const CATEGORY_LABEL: Record<Category, string> = {
  technique: 'Technique',
  coordination: 'Coordination',
  time_feel: 'Time & feel',
}

export const STATE_LABEL: Record<SkillState, string> = {
  backlog: 'Backlog',
  in_progress: 'In progress',
  done: 'Done',
  passed_on: 'Passed on',
}

export const OUTCOME_LABEL: Record<Outcome, string> = {
  done: 'Done',
  extended: 'Extend',
  backlog: 'Back to backlog',
}

export const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** '2026-12-14' -> 'Dec 14' */
export function shortDate(iso: string): string {
  const [, m, d] = iso.split('-').map(Number)
  return `${MONTHS_SHORT[m - 1]} ${d}`
}

/** '2026-12-01' -> 'December' */
export function monthName(iso: string): string {
  return MONTHS_LONG[Number(iso.split('-')[1]) - 1]
}

/** '2026-10-01' -> 'Oct' */
export function monthShort(iso: string): string {
  return MONTHS_SHORT[Number(iso.split('-')[1]) - 1]
}

/** Range like 'Dec 26–27' or 'Jan 31–Feb 1'. */
export function dayRange(a: string, b: string): string {
  const [, ma] = a.split('-').map(Number)
  const [, mb, db] = b.split('-').map(Number)
  return ma === mb ? `${shortDate(a)}–${db}` : `${shortDate(a)}–${shortDate(b)}`
}

/** The month after a label month: '2026-12-01' -> '2027-01-01' */
export function nextMonth(iso: string): string {
  const [y, m] = iso.split('-').map(Number)
  const ny = m === 12 ? y + 1 : y
  const nm = m === 12 ? 1 : m + 1
  return `${ny}-${String(nm).padStart(2, '0')}-01`
}

// ---- redesign ----

/** Category colours: Technique green, Coordination cyan, Time & feel purple. */
export const CAT_COLOR: Record<Category, string> = {
  technique: '#30D158',
  coordination: '#64D2FF',
  time_feel: '#BF5AF2',
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

/** Day of week 0 (Sunday) … 6 for an ISO date. */
export function weekday(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay()
}

/** '2026-12-14' -> 'Monday, Dec 14' */
export function weekdayLong(iso: string): string {
  return `${WEEKDAYS[weekday(iso)]}, ${shortDate(iso)}`
}

/** Days in the month of an ISO date. */
export function daysInMonth(iso: string): number {
  const [y, m] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m, 0)).getUTCDate()
}

/** 'Today', 'Yesterday' or 'Dec 12'. */
export function relDay(iso: string, today: string): string {
  if (iso === today) return 'Today'
  const [y, m, d] = today.split('-').map(Number)
  const y2 = new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10)
  return iso === y2 ? 'Yesterday' : shortDate(iso)
}

/** The first of the month `n` months after (negative: before) an ISO date's month. */
export function monthAdd(iso: string, n: number): string {
  const [y, m] = iso.split('-').map(Number)
  const t = y * 12 + (m - 1) + n
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}-01`
}

/** The hints shown on a pool card, joined with " · ". */
export function poolHints(s: PoolSkill): string[] {
  const hints: string[] = []
  hints.push(s.step_count === 0 ? 'no steps yet' : `${s.step_count} step${s.step_count === 1 ? '' : 's'}`)
  if (s.last_step_position !== null && s.state !== 'done') hints.push(`last at step ${s.last_step_position}`)
  if (s.explored_count > 0) hints.push(`tried ${s.explored_count}× while exploring`)
  if (s.unblocks.length > 0) hints.push(`unblocks ${s.unblocks.join(', ')}`)
  if (s.left_cycle_month && s.state === 'backlog') hints.push(`back from ${monthShort(s.left_cycle_month)}`)
  return hints
}
