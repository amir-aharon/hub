// Read hooks over the nutrition views. RLS scopes every row to the signed-in user,
// so no user filter is sent. Views are the contract (plan Tasks 1–3 "Interfaces").
import { useCallback, useEffect, useRef, useState } from 'react'
import { core, nutrition, supabase } from '../../lib/supabase'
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
}

export type WeightDailyRow = { day: string; weight_kg: Num; avg_7d: Num }
export type PaceRow = { day: string; expected_kg: Num }
export type WarningRow = { module: string; priority: number; code: string; text: string }

// ---- generic loader ----

export type QueryState<T> = { data: T | null; loading: boolean; error: string | null; reload: () => void }

/** Runs `fn` on mount, on reload(), and when the app comes back to the foreground. */
export function useQuery<T>(fn: () => Promise<T>, deps: unknown[] = []): QueryState<T> {
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const fnRef = useRef(fn)
  fnRef.current = fn

  const load = useCallback(() => {
    let cancelled = false
    setLoading(true)
    fnRef
      .current()
      .then((d) => {
        if (!cancelled) {
          setData(d)
          setError(null)
        }
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, deps)

  useEffect(() => {
    const cancel = load()
    const onVisible = () => {
      if (document.visibilityState === 'visible') load()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      cancel()
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [load])

  return { data, loading, error, reload: () => void load() }
}

/** Throws a readable Error for a supabase-js error result. */
export function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message)
  return res.data
}

async function userId(): Promise<string> {
  const { data } = await supabase.auth.getSession()
  const id = data.session?.user.id
  if (!id) throw new Error('not signed in')
  return id
}

/** The user's local "today" (core.local_today), never the browser clock. */
export async function fetchLocalToday(): Promise<string> {
  const day = check(await core().rpc('local_today', { p_user: await userId() }))
  return String(day)
}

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
