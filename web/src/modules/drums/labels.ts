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

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** '2026-12-14' -> 'Dec 14' */
export function shortDate(iso: string): string {
  const [, m, d] = iso.split('-').map(Number)
  return `${MONTHS[m - 1]} ${d}`
}

/** '2026-12-01' -> 'December' */
export function monthName(iso: string): string {
  return MONTHS_LONG[Number(iso.split('-')[1]) - 1]
}

/** '2026-10-01' -> 'Oct' */
export function monthShort(iso: string): string {
  return MONTHS[Number(iso.split('-')[1]) - 1]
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
