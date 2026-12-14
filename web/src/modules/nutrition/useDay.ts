// Day model: one day's summary + entries + budget, with optimistic totals between reloads.
import { useCallback, useRef, useState } from 'react'
import { core, nutrition } from '../../lib/supabase'
import { check, useQuery, userId } from '../../lib/query'
import { addDays, num } from '../../lib/format'
import { FOOD_COLUMNS } from './queries'
import type { DailySummaryRow, FoodEntry, Status, WeekBalanceRow } from './queries'

/** Signed deltas applied on top of the view's numbers until the next reload. */
export type LocalChange = { kcalLo: number; kcalHi: number; protein: number; pending: number }
export type DayTotals = { lo: number; hi: number; mid: number; protein: number; pending: number }

type DayData = {
  /** The day this snapshot was loaded for; a mismatch with `date` means it's still loading. */
  date: string
  summary: DailySummaryRow | null
  entries: FoodEntry[]
  budget: number | null
  proteinTarget: number | null
}

async function targetAt(uid: string, key: string, day: string): Promise<number | null> {
  return num(check(await core().rpc('target_at', { p_user: uid, p_key: key, p_day: day })))
}

export function useDay(date: string) {
  const q = useQuery<DayData>(async () => {
    const uid = await userId()
    const [sumRes, entRes] = await Promise.all([
      nutrition().from('daily_summary').select('*').eq('day', date).maybeSingle(),
      nutrition()
        .from('food_entries')
        .select(FOOD_COLUMNS)
        .eq('eaten_on', date)
        .order('logged_at', { ascending: true })
        .order('id', { ascending: true }),
    ])
    const summary = (check(sumRes) as DailySummaryRow | null) ?? null
    const entries = (check(entRes) ?? []) as FoodEntry[]
    // A day's own budget; days with no summary row fall back to the target in force that day.
    const budget = summary ? num(summary.budget) : await targetAt(uid, 'kcal_budget_daily', date)
    const proteinTarget = await targetAt(uid, 'protein_g_daily', date)
    return { date, summary, entries, budget, proteinTarget }
  }, [date])

  // Deltas belong to the data snapshot they were applied on; a new snapshot (reload) drops them.
  const [local, setLocal] = useState<{ base: DayData | null; sum: LocalChange }>({
    base: null,
    sum: { kcalLo: 0, kcalHi: 0, protein: 0, pending: 0 },
  })
  // A write error belongs to the day it happened on; another day never shows it.
  const [writeErr, setWriteErr] = useState<{ date: string; message: string } | null>(null)
  const writeError = writeErr && writeErr.date === date ? writeErr.message : null
  const dateRef = useRef(date)
  dateRef.current = date

  // Never show another day's snapshot: until this date's data arrives, there is none.
  const data = q.data && q.data.date === date ? q.data : null
  const d = data && local.base === data ? local.sum : { kcalLo: 0, kcalHi: 0, protein: 0, pending: 0 }
  const s = data?.summary ?? null
  const lo = (num(s?.kcal_low) ?? 0) + d.kcalLo
  const hi = (num(s?.kcal_high) ?? 0) + d.kcalHi
  const totals: DayTotals = {
    lo,
    hi,
    mid: (num(s?.kcal_mid) ?? 0) + (d.kcalLo + d.kcalHi) / 2,
    protein: (num(s?.protein_g) ?? 0) + d.protein,
    pending: (num(s?.pending_count) ?? 0) + d.pending,
  }

  const apply = useCallback(
    (c: LocalChange) => {
      setLocal((prev) => {
        const cur = prev.base === data ? prev.sum : { kcalLo: 0, kcalHi: 0, protein: 0, pending: 0 }
        return {
          base: data,
          sum: {
            kcalLo: cur.kcalLo + c.kcalLo,
            kcalHi: cur.kcalHi + c.kcalHi,
            protein: cur.protein + c.protein,
            pending: cur.pending + c.pending,
          },
        }
      })
    },
    [data],
  )

  // q.reload changes identity every render; keep reload (and run) stable through a ref.
  const qReload = useRef(q.reload)
  qReload.current = q.reload
  // Deltas stay until the fresh snapshot replaces the one they were applied on, so the
  // ring doesn't jump back while the reload is in flight.
  const reload = useCallback(() => {
    qReload.current()
  }, [])
  const resetAndReload = useCallback(() => {
    setLocal({ base: null, sum: { kcalLo: 0, kcalHi: 0, protein: 0, pending: 0 } })
    qReload.current()
  }, [])

  /** Runs a write; on failure reloads (dropping deltas), sets `error`, and resolves false. */
  const run = useCallback(
    async (write: () => Promise<void>): Promise<boolean> => {
      try {
        await write()
        setWriteErr(null)
        return true
      } catch (e) {
        setWriteErr({ date: dateRef.current, message: e instanceof Error ? e.message : String(e) })
        resetAndReload()
        return false
      }
    },
    [resetAndReload],
  )

  return {
    summary: s,
    entries: data?.entries ?? [],
    budget: data?.budget ?? null,
    proteinTarget: data?.proteinTarget ?? null,
    totals,
    apply,
    reload,
    run,
    loading: q.loading || data === null,
    /** True once this date's data has loaded. */
    ready: data !== null,
    /** Why this day's load failed (a failed write is `writeError`). */
    error: q.error,
    writeError,
  }
}

export type StripDay = { day: string; status: Status | null; confirmed: boolean; kcalMid: number | null; budget: number | null }
export type WeekStrip = { weekStart: string; days: StripDay[]; balance: WeekBalanceRow | null }

/** The 7 days of the week containing `anchor`, plus that week's balance. */
export function useWeekStrip(anchor: string) {
  return useQuery<WeekStrip>(async () => {
    const uid = await userId()
    const weekStart = String(check(await core().rpc('week_start', { p_user: uid, p_day: anchor })))
    const [rowsRes, balRes] = await Promise.all([
      nutrition().from('daily_summary').select('*').gte('day', weekStart).lte('day', addDays(weekStart, 6)),
      nutrition().from('week_balance').select('*').eq('week_start', weekStart).maybeSingle(),
    ])
    const byDay = new Map(((check(rowsRes) ?? []) as DailySummaryRow[]).map((r) => [r.day, r]))
    const days = Array.from({ length: 7 }, (_, i) => {
      const day = addDays(weekStart, i)
      const r = byDay.get(day)
      return { day, status: r?.status ?? null, confirmed: r?.confirmed === true, kcalMid: r ? num(r.kcal_mid) : null, budget: r ? num(r.budget) : null }
    })
    return { weekStart, days, balance: (check(balRes) as WeekBalanceRow | null) ?? null }
  }, [anchor])
}

/** The `timezone` setting, or null until loaded / when unset. */
export function useTimezone(): string | null {
  const q = useQuery(async () => {
    const r = check(await core().from('settings').select('value').eq('key', 'timezone').maybeSingle()) as { value: string } | null
    return r?.value ?? ''
  })
  return q.data || null
}

/** True when the entry was logged on a later local date than the day it was eaten on. */
export function isAddedLater(e: FoodEntry, tz: string): boolean {
  let loggedOn: string
  try {
    loggedOn = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(e.logged_at))
  } catch {
    return false
  }
  return e.eaten_on < loggedOn
}
