// Read hooks over the nutrition views. RLS scopes every row to the signed-in user,
// so no user filter is sent. Views are the contract (plan Tasks 1–3 "Interfaces").
import { useEffect, useRef } from 'react'
import { core, nutrition } from '../../lib/supabase'
import { check, fetchLocalToday, useQuery, userId } from '../../lib/query'
import { addDays } from '../../lib/format'

// ---- row types (numeric columns may arrive as number or string; format.num() handles both) ----

type Num = number | string | null
export type Status = 'deficit' | 'even' | 'surplus'

export type TodayRow = {
  day: string
  budget: Num
  kcal_low: Num
  kcal_mid: Num
  kcal_high: Num
  space_left: Num
  space_left_low: Num
  space_left_high: Num
  protein_g: Num
  protein_target: Num
  pending_count: Num
}

export type DailySummaryRow = {
  day: string
  kcal_low: Num
  kcal_mid: Num
  kcal_high: Num
  protein_g: Num
  budget: Num
  provisional_status: Status | null
  tag_status: Status | null
  status: Status | null
  confirmed: boolean | null
  pending_count: Num
}

export type WeekBalanceRow = {
  week_start: string
  deficit: Num
  even: Num
  surplus: Num
  unconfirmed: Num
  balance: Num
}

export type ProgressRow = {
  latest_day: string | null
  latest_weight: Num
  current_avg: Num
  rate_kg_wk: Num
  weigh_ins_14d: Num
  target_rate: Num
  goal_kg: Num
  eta_weeks: Num
  start_date: string | null
  start_weight: Num
  budget_hint_kcal: Num
  pace_tolerance: Num
  off_pace: 'slow' | 'fast' | null
}

export type FoodKind = 'product' | 'estimate' | 'pending'

/** A food_entries row. Pending entries have all three numbers null. */
export type FoodEntry = {
  id: number
  eaten_on: string
  logged_at: string
  description: string
  product_id: number | null
  kind: FoodKind
  servings: Num
  kcal_low: Num
  kcal_high: Num
  protein_g: Num
}

export const FOOD_COLUMNS = 'id, eaten_on, logged_at, description, product_id, kind, servings, kcal_low, kcal_high, protein_g'

export type ProductRow = {
  id: number
  name: string
  aliases: string[] | null
  kcal_per_serving: Num
  protein_g_per_serving: Num
  active: boolean
}

export type WeightDailyRow = { day: string; weight_kg: Num; avg_7d: Num }
export type PaceRow = { day: string; expected_kg: Num }
export type WarningRow = { module: string; priority: number; code: string; text: string }

// Generic loader and helpers live in lib/query; re-exported for existing imports.
export { useQuery, check, fetchLocalToday } from '../../lib/query'
export type { QueryState } from '../../lib/query'

// ---- hooks ----

export function useToday() {
  return useQuery(async () => check(await nutrition().from('today').select('*').maybeSingle()) as TodayRow | null)
}

export type WeekData = {
  today: string
  weekStart: string
  /** 7 entries, one per day from weekStart; `row` is null for days with nothing logged or tagged. */
  days: { day: string; row: DailySummaryRow | null }[]
  balance: WeekBalanceRow | null
}

/** Current-week daily_summary rows + the week_balance row. */
export function useWeek() {
  return useQuery<WeekData>(async () => {
    const uid = await userId()
    const today = String(check(await core().rpc('local_today', { p_user: uid })))
    const weekStart = String(check(await core().rpc('week_start', { p_user: uid, p_day: today })))
    const weekEnd = addDays(weekStart, 6)
    const [rowsRes, balRes] = await Promise.all([
      nutrition().from('daily_summary').select('*').gte('day', weekStart).lte('day', weekEnd),
      nutrition().from('week_balance').select('*').eq('week_start', weekStart).maybeSingle(),
    ])
    const rows = (check(rowsRes) ?? []) as DailySummaryRow[]
    const byDay = new Map(rows.map((r) => [r.day, r]))
    const days = Array.from({ length: 7 }, (_, i) => {
      const day = addDays(weekStart, i)
      return { day, row: byDay.get(day) ?? null }
    })
    return { today, weekStart, days, balance: (check(balRes) as WeekBalanceRow | null) ?? null }
  })
}

export function useProgress() {
  return useQuery(async () => check(await nutrition().from('progress').select('*').maybeSingle()) as ProgressRow | null)
}

/** Daily weights, oldest first (last ~6 months). */
export function useWeightSeries() {
  return useQuery(async () => {
    const rows = check(
      await nutrition().from('weight_daily').select('day, weight_kg, avg_7d').order('day', { ascending: false }).limit(180),
    ) as WeightDailyRow[] | null
    return (rows ?? []).slice().reverse()
  })
}

export function usePaceLine() {
  return useQuery(async () => {
    const rows = check(await nutrition().from('pace_line').select('day, expected_kg').order('day')) as PaceRow[] | null
    return rows ?? []
  })
}

/** All active warnings, most important first. */
export function useWarnings() {
  return useQuery(async () => {
    const rows = check(await nutrition().from('warnings').select('*').order('priority')) as WarningRow[] | null
    return rows ?? []
  })
}

/** All products (active and not), by name. The + sheet shows the active ones. */
export function useProducts() {
  return useQuery(async () => {
    const rows = check(
      await nutrition().from('products').select('id, name, aliases, kcal_per_serving, protein_g_per_serving, active').order('name'),
    ) as ProductRow[] | null
    return rows ?? []
  })
}

/** The earliest day with a daily_summary row (the day swipe's lower bound), or null when there is none. */
export function useFirstDay() {
  return useQuery(async () => {
    const r = check(await nutrition().from('daily_summary').select('day').order('day').limit(1).maybeSingle()) as { day: string } | null
    return r?.day ?? null
  })
}

/** core.local_today, as a hook. */
export function useLocalToday() {
  const q = useQuery(() => fetchLocalToday())
  // A laptop left open past midnight: re-check on focus and once a minute.
  const reload = useRef(q.reload)
  reload.current = q.reload
  useEffect(() => {
    const again = () => reload.current()
    window.addEventListener('focus', again)
    const t = setInterval(again, 60_000)
    return () => {
      window.removeEventListener('focus', again)
      clearInterval(t)
    }
  }, [])
  return q
}
