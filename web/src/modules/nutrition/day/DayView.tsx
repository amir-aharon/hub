// The day view: Today (no date) or a past day. Week strip, double ring, totals, the tag
// tile slot (Task 7) and the food log. Swiping the ring area moves a day at a time.
import { useEffect, useRef, useState } from 'react'
import { animate, motion, useReducedMotion } from 'motion/react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { springTo, usePager, useToast } from '../../../ui/motion'
import { addDays, num } from '../../../lib/format'
import { useFirstDay, useLocalToday, useProducts } from '../queries'
import type { FoodEntry } from '../queries'
import { useDay, useTimezone, useWeekStrip } from '../useDay'
import type { DayTotals, LocalChange } from '../useDay'
import { addMeal, addProduct, deleteEntry, restoreEntry, updateEntry } from '../writes'
import type { MealValue } from '../writes'
import { BudgetRing } from './BudgetRing'
import type { RingMode } from './BudgetRing'
import { FoodLog } from './FoodLog'
import type { LogRow } from './FoodLog'
import { FoodSheet, entryProductName } from './FoodSheet'
import type { AddItems, SheetMode } from './FoodSheet'
import { TagTile } from './TagTile'
import { WeekStrip } from './WeekStrip'
import { CYAN, GREEN, ORANGE, ZERO, addChange, changeOf, entryNums, fmt, longDate, pendingText, weekday } from './util'

const ISO = /^\d{4}-\d{2}-\d{2}$/
const t2 = 'text-[rgba(235,235,245,.6)]'
/** How long the previous day's numbers may stand in while the next one loads. */
const GRACE_MS = 150

/** `date` omitted = today (core.local_today, never the browser clock). */
export function DayView({ date }: { date?: string }) {
  const today = useLocalToday()
  if (today.error && !today.data) return <p className="pt-6 text-[15px] text-[#FF453A]">{today.error}</p>
  if (!today.data) return null
  // Today lives at /nutrition; the future and bad dates go there too.
  if (date !== undefined && (!ISO.test(date) || date >= today.data)) return <Navigate to="/nutrition" replace />
  return <Day today={today.data} date={date ?? today.data} />
}

export default DayView

/** What the ring, totals and log show: this day's data, or the last day's while it loads. */
type Shown = { date: string; totals: DayTotals; budget: number | null; proteinTarget: number | null; entries: FoodEntry[] }

function Day({ today, date }: { today: string; date: string }) {
  const navigate = useNavigate()
  const reduced = useReducedMotion()
  const toast = useToast()
  const past = date !== today

  const day = useDay(date)
  const strip = useWeekStrip(date)
  const first = useFirstDay()
  const products = useProducts()
  const tz = useTimezone()

  // For a short grace while the next day loads, keep the previous day's numbers so the ring
  // springs from them instead of dropping to zero. After it, or at once on a load error, show a
  // neutral state for the new date. Rows and + only act on data loaded for `date`.
  const shownRef = useRef<Shown | null>(null)
  if (day.ready) {
    shownRef.current = { date, totals: day.totals, budget: day.budget, proteinTarget: day.proteinTarget, entries: day.entries }
  }
  const [expired, setExpired] = useState<string | null>(null)
  useEffect(() => {
    if (day.ready) {
      setExpired(null)
      return
    }
    const t = setTimeout(() => setExpired(date), GRACE_MS)
    return () => clearTimeout(t)
  }, [date, day.ready])
  const loadFailed = !day.ready && day.error !== null
  const stale = !day.ready && !loadFailed && expired !== date && shownRef.current !== null
  const shown = day.ready || stale ? shownRef.current : null
  /** Only rows loaded for the day on screen can be edited or deleted. */
  const actionable = (e: FoodEntry) => day.ready && e.eaten_on === date

  // The ring reading resets to kcal on every day change.
  const [ring, setRing] = useState<{ date: string; mode: RingMode }>({ date, mode: 'kcal' })
  const mode: RingMode = ring.date === date ? ring.mode : 'kcal'

  // The day the tag tile is on; the strip outlines it while it differs from the viewed day.
  const [tagged, setTagged] = useState<{ viewed: string; day: string } | null>(null)
  const tagDay = tagged && tagged.viewed === date ? tagged.day : null

  // ---- navigation ----
  const firstDay = first.data ?? null
  const canPrev = firstDay !== null && date > firstDay
  const canNext = date < today
  const goTo = (d: string) => navigate(d === today ? '/nutrition' : `/nutrition/day/${d}`, { replace: true })
  const pager = usePager({
    canPrev,
    canNext,
    onPrev: () => goTo(addDays(date, -1)),
    onNext: () => goTo(addDays(date, 1)),
  })
  /** Open a day from the strip or the Today button: earlier days enter from the left. */
  const pick = (d: string) => {
    if (d === date) return
    const dir = d > date ? 1 : -1
    goTo(d)
    if (reduced) {
      pager.x.stop()
      pager.x.set(0)
      pager.opacity.set(0.4)
      animate(pager.opacity, 1, { duration: 0.2, ease: 'easeOut' })
      return
    }
    pager.x.set(dir * 90)
    springTo(pager.x, 0)
  }

  // ---- rows: hide deleted ones by key, grow in the ones added since the day opened ----
  const [gone, setGone] = useState<ReadonlySet<number>>(new Set())
  const [leaving, setLeaving] = useState<ReadonlySet<number>>(new Set())
  const [gen, setGen] = useState<Readonly<Record<number, number>>>({})
  const known = useRef<{ date: string; ids: Set<number> }>({ date: '', ids: new Set() })
  if (shown && known.current.date !== shown.date) known.current = { date: shown.date, ids: new Set(shown.entries.map((e) => e.id)) }
  const rows: LogRow[] = (shown?.entries ?? [])
    .filter((e) => !gone.has(e.id))
    .map((e) => ({ entry: e, key: `${e.id}:${gen[e.id] ?? 0}`, fresh: !known.current.ids.has(e.id), leaving: leaving.has(e.id) }))
  useEffect(() => {
    shown?.entries.forEach((e) => known.current.ids.add(e.id))
  })

  // ---- writes: apply() first, then the write, then reload() ----
  const latest = useRef({ date, day, strip, first })
  latest.current = { date, day, strip, first }

  async function write(forDate: string, delta: LocalChange, w: () => Promise<void>): Promise<boolean> {
    const L = latest.current
    // An Undo can land after a day change; only move the ring if it's this day's.
    if (L.date === forDate && L.day.ready) L.day.apply(delta)
    const ok = await L.day.run(w)
    const now = latest.current
    if (ok) now.day.reload()
    now.strip.reload()
    if (now.first.data === null) now.first.reload()
    return ok
  }

  const [sheet, setSheet] = useState<{ open: boolean; mode: SheetMode; n: number; date: string }>({ open: false, mode: { kind: 'add' }, n: 0, date })
  const openSheet = (m: SheetMode) => {
    if (!day.ready || (m.kind === 'edit' && !actionable(m.entry))) return
    setSheet((s) => ({ open: true, mode: m, n: s.n + 1, date }))
  }
  const closeSheet = () => setSheet((s) => ({ ...s, open: false }))

  // Parts of the open sheet's draft already in the database (a write can fail half way), so a
  // retry sends only what's missing instead of adding the products twice.
  const saved = useRef<{ n: number; products: Set<string>; meal: boolean }>({ n: -1, products: new Set(), meal: false })
  const add = async (all: AddItems): Promise<boolean> => {
    if (saved.current.n !== sheet.n) saved.current = { n: sheet.n, products: new Set(), meal: false }
    const done = saved.current
    const key = (id: number, count: number) => `${id}:${count}`
    const items: AddItems = {
      products: all.products.filter(({ product, count }) => !done.products.has(key(product.id, count))),
      meal: done.meal ? null : all.meal,
    }
    let delta = ZERO
    for (const { product, count } of items.products) {
      const k = (num(product.kcal_per_serving) ?? 0) * count
      delta = addChange(delta, { kcalLo: k, kcalHi: k, protein: (num(product.protein_g_per_serving) ?? 0) * count, pending: 0 })
    }
    const meal = items.meal
    if (meal) delta = addChange(delta, 'lo' in meal ? { kcalLo: meal.lo, kcalHi: meal.hi, protein: meal.protein, pending: 0 } : { ...ZERO, pending: 1 })
    const d = sheet.date
    // The sheet stays up until the write lands, so a failure never loses what was typed.
    const ok = await write(d, delta, async () => {
      for (const { product, count } of items.products) {
        await addProduct(d, product.id, count)
        done.products.add(key(product.id, count))
      }
      if (meal) {
        await addMeal(d, meal)
        done.meal = true
      }
    })
    if (ok) closeSheet()
    return ok
  }

  const saveProduct = (e: FoodEntry, count: number) => {
    closeSheet()
    const old = entryNums(e)
    const sv = num(e.servings)
    const servings = sv !== null && sv > 0 ? sv : 1
    const scale = count / servings
    const next = { lo: old.lo * scale, hi: old.hi * scale, protein: old.protein * scale, pending: false }
    if (count === servings) return
    const name = entryProductName(e, products.data ?? [])
    void write(e.eaten_on, addChange(changeOf(next), changeOf(old, -1)), () =>
      updateEntry(e.id, {
        servings: count,
        description: count === 1 ? name : `${count} × ${name}`,
        kcal_low: next.lo,
        kcal_high: next.hi,
        protein_g: next.protein,
      }),
    )
  }

  const saveMeal = (e: FoodEntry, m: MealValue) => {
    closeSheet()
    const old = entryNums(e)
    if (!('lo' in m)) {
      if (m.text !== e.description) void write(e.eaten_on, ZERO, () => updateEntry(e.id, { description: m.text }))
      return
    }
    const next = { lo: m.lo, hi: m.hi, protein: m.protein, pending: false }
    void write(e.eaten_on, addChange(changeOf(next), changeOf(old, -1)), () =>
      updateEntry(e.id, { description: m.text, kcal_low: m.lo, kcal_high: m.hi, protein_g: m.protein }),
    )
  }

  /** Deletes with Undo. `hideNow`: the row is already out of sight (swiped away). */
  const remove = async (e: FoodEntry, hideNow = true) => {
    if (hideNow) setGone((s) => new Set(s).add(e.id))
    const holder: { e: FoodEntry | null } = { e: null }
    const ok = await write(e.eaten_on, changeOf(entryNums(e), -1), async () => {
      holder.e = await deleteEntry(e.id)
    })
    const removed = holder.e
    if (!ok || !removed) {
      // A failed delete that beat the collapse timer: the row must not start collapsing now.
      clearTimeout(leaveTimers.current.get(e.id))
      leaveTimers.current.delete(e.id)
      // Bring the row back under a new key (the collapsed SwipeRow never resets).
      setGone((s) => {
        const n = new Set(s)
        n.delete(e.id)
        return n
      })
      setLeaving((s) => {
        const n = new Set(s)
        n.delete(e.id)
        return n
      })
      setGen((g) => ({ ...g, [e.id]: (g[e.id] ?? 0) + 1 }))
      return
    }
    toast.show(`Deleted ${e.description}`, () => {
      void write(removed.eaten_on, changeOf(entryNums(removed)), () => restoreEntry(removed))
    })
  }

  // Delete from the sheet: the write runs at once; the row collapses once the sheet is down.
  const leaveTimers = useRef(new Map<number, ReturnType<typeof setTimeout>>())
  useEffect(() => {
    const timers = leaveTimers.current
    return () => timers.forEach((t) => clearTimeout(t))
  }, [])
  const deleteFromSheet = (e: FoodEntry) => {
    closeSheet()
    if (!actionable(e)) return
    const t = setTimeout(() => {
      leaveTimers.current.delete(e.id)
      setLeaving((s) => new Set(s).add(e.id))
    }, reduced ? 0 : 200)
    leaveTimers.current.set(e.id, t)
    void remove(e, false)
  }

  /** A sheet-deleted row finished collapsing: drop it from the list. */
  const onLeft = (e: FoodEntry) => {
    setGone((s) => new Set(s).add(e.id))
    setLeaving((s) => {
      const n = new Set(s)
      n.delete(e.id)
      return n
    })
  }

  // ---- render ----
  const totals = shown?.totals ?? null
  const budget = shown?.budget ?? null
  const proteinTarget = shown?.proteinTarget ?? null
  const pending = totals ? Math.max(0, totals.pending) : 0
  const firstRun = day.ready && day.budget === null

  return (
    <div className="overflow-x-clip">
      <div className={`text-[13px] font-semibold uppercase leading-[18px] tracking-[.02em] ${t2}`}>{longDate(date)}</div>
      <div className="mb-2 mt-0.5 flex items-center justify-between gap-2">
        <h1 className="m-0 text-[34px] font-bold leading-[41px] tracking-[-0.022em]">{past ? weekday(date) : 'Today'}</h1>
        {past && (
          <button
            type="button"
            onClick={() => pick(today)}
            className="press h-9 rounded-full bg-[rgba(48,209,88,.18)] px-3.5 text-[15px] font-semibold text-[#30D158]"
          >
            Today
          </button>
        )}
      </div>

      <WeekStrip strip={strip.data} selected={date} today={today} firstDay={firstDay} outlined={tagDay !== date ? tagDay : null} onPick={pick} />

      <motion.div style={{ x: pager.x, opacity: pager.opacity }}>
        {firstRun && (
          <div className="mt-3 flex flex-col items-start gap-2.5 rounded-[22px] bg-[#1C1C1E] p-4">
            <h2 className="m-0 text-xl font-bold leading-[25px] tracking-[-0.012em]">Set your goal to start</h2>
            <div className={`text-[13px] leading-[18px] ${t2}`}>
              You can log food already. Once there's a budget, the ring shows how much room is left.
            </div>
            <Link to="/nutrition/plan" className="press flex h-10 items-center rounded-full bg-[rgba(48,209,88,.18)] px-4 font-semibold text-[#30D158]">
              Open Plan
            </Link>
          </div>
        )}

        <div {...pager.bind}>
          <div className="mb-2.5 mt-3.5 flex justify-center">
            <BudgetRing
              totals={totals}
              budget={budget}
              proteinTarget={proteinTarget}
              past={past}
              mode={mode}
              onToggle={() => setRing({ date, mode: mode === 'kcal' ? 'protein' : 'kcal' })}
            />
          </div>
          <div className="-mt-0.5 mb-2.5 flex min-h-0 justify-center">
            {pending > 0 && (
              <span
                className="rounded-full border-[1.5px] border-dashed px-3 py-[3px] text-[13px] font-semibold"
                style={{ color: ORANGE, borderColor: ORANGE }}
              >
                {pendingText(pending)}
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3 rounded-[22px] bg-[#1C1C1E] px-4 py-3.5">
            <div>
              <div className={`flex items-center gap-1.5 text-[13px] leading-[18px] ${t2}`}>
                <i className="block h-2.5 w-2.5 rounded-full" style={{ background: GREEN }} />
                Eaten
              </div>
              <div className="whitespace-nowrap text-[22px] font-semibold tabular-nums">
                <span>{totals ? `~${fmt(totals.mid)}` : '–'}</span>
                <span className={`text-[15px] font-medium ${t2}`}>{budget !== null ? ` / ${fmt(budget)}` : ' kcal'}</span>
              </div>
            </div>
            <div>
              <div className={`flex items-center gap-1.5 text-[13px] leading-[18px] ${t2}`}>
                <i className="block h-2.5 w-2.5 rounded-full" style={{ background: CYAN }} />
                Protein
              </div>
              <div className="whitespace-nowrap text-[22px] font-semibold tabular-nums">
                <span>{totals ? Math.round(totals.protein) : '–'}</span>
                <span className={`text-[15px] font-medium ${t2}`}>{proteinTarget !== null ? ` / ${Math.round(proteinTarget)} g` : ' g'}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-3 flex flex-col gap-3">
          <TagTile
            viewedDay={date}
            today={today}
            revision={day.summary ? `${day.summary.status}|${day.summary.kcal_mid}|${day.summary.pending_count}` : ''}
            onDayChange={(d) => setTagged({ viewed: date, day: d })}
            onTagged={() => strip.reload()}
          />
          <FoodLog
            rows={rows}
            tz={tz}
            note={past ? 'Missed something? Add it here or tell Claude.' : "Dinner usually goes unlogged. That's expected."}
            loadFailed={loadFailed}
            writeFailed={day.writeError !== null}
            onRetry={day.reload}
            disabled={!day.ready}
            onAdd={() => openSheet({ kind: 'add' })}
            onEdit={(e) => openSheet({ kind: 'edit', entry: e })}
            onSwipeDelete={(e) => {
              if (actionable(e)) void remove(e)
              // Not this day's row: bring the collapsed row back under a new key.
              else setGen((g) => ({ ...g, [e.id]: (g[e.id] ?? 0) + 1 }))
            }}
            onLeft={onLeft}
          />
        </div>
      </motion.div>

      <FoodSheet
        open={sheet.open}
        mode={sheet.mode}
        instance={sheet.n}
        date={date}
        past={past}
        tz={tz}
        products={products.data ?? []}
        onClose={closeSheet}
        onAdd={add}
        onSaveProduct={saveProduct}
        onSaveMeal={saveMeal}
        onDelete={deleteFromSheet}
        onEditProducts={() => {
          closeSheet()
          navigate('/nutrition/plan')
        }}
      />
    </div>
  )
}
