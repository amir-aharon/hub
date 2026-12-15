// Progress: "am I on track for the goal, and when do I get there?" The goal ring is the hero;
// the Rate and Goal tiles and the warning cards sit under it, then the chart. Dragging across
// the chart moves the ring and the plan tick to that day; letting go springs back to today.
// Every number comes from the views (progress, weight_daily, pace_line, warnings); the scrub
// only reads past rows.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useReducedMotion } from 'motion/react'
import { Link } from 'react-router-dom'
import { addDays, dayIndex, num, shortDate } from '../../../lib/format'
import { useLocalToday, usePaceLine, useProgress, useWarnings, useWeightSeries } from '../queries'
import type { PaceRow, ProgressRow, WarningRow, WeightDailyRow } from '../queries'
import { GREEN, ORANGE, T2, fmt } from '../day/util'
import { GoalRing } from './GoalRing'
import { WeightChart } from './WeightChart'
import type { ChartData, ChartMode } from './WeightChart'

const t2 = 'text-[rgba(235,235,245,.6)]'
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
/** 0.6 -> "0.6", 0.25 -> "0.25" (numeric columns may arrive as strings). */
const plain = (v: number) => String(Number(v.toFixed(3)))

export function Progress({ wide = false, onPlan }: { wide?: boolean; onPlan?: () => void }) {
  const today = useLocalToday()
  const progress = useProgress()
  const series = useWeightSeries()
  const pace = usePaceLine()
  const warnings = useWarnings()

  const error = today.error ?? progress.error ?? series.error ?? pace.error ?? warnings.error
  // Only the first load shows the loading state; later refetches keep the last data on screen
  // (the chart zoom and scrub state live below and must survive them).
  const progressLoaded = useRef(false)
  if (!progress.loading) progressLoaded.current = true
  const ready = today.data !== null && progressLoaded.current && series.data !== null && pace.data !== null && warnings.data !== null

  return (
    <div>
      {!ready ? (
        <>
          <Header kicker="The cut" onPlan={onPlan} />
          {error && <p className="pt-2 text-[15px] text-[#FF453A]">{error}</p>}
        </>
      ) : (
        <Loaded
          wide={wide}
          onPlan={onPlan}
          today={today.data!}
          p={progress.data ?? null}
          series={series.data!}
          pace={pace.data!}
          warnings={warnings.data!}
        />
      )}
    </div>
  )
}

export default Progress

function Header({ kicker, onPlan }: { kicker: string; onPlan?: () => void }) {
  return (
    <div className="flex items-end justify-between">
      <div>
        <div className={`text-[13px] font-semibold uppercase leading-[18px] tracking-[.02em] ${t2}`}>{kicker}</div>
        <h1 className="m-0 mb-2.5 mt-0.5 text-[34px] font-bold leading-[41px] tracking-[-0.022em]">Progress</h1>
      </div>
      {onPlan && (
        <button
          type="button"
          aria-label="Plan"
          onClick={onPlan}
          className="press mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-[rgba(120,120,128,.24)]"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#30D158" strokeWidth="2" aria-hidden>
            <circle cx="12" cy="12" r="3.2" />
            <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" />
          </svg>
        </button>
      )}
    </div>
  )
}

/** What a set-up cut needs before the ring can fill. */
type Cut = {
  start: string
  startWeight: number
  goal: number
  targetRate: number
  current: number
  rate: number | null
  eta: number | null
  tol: number
  offPace: 'slow' | 'fast' | null
  hint: number | null
  weighIns: number
}

function cutOf(p: ProgressRow | null): Cut | null {
  if (!p || !p.start_date) return null
  const startWeight = num(p.start_weight)
  const goal = num(p.goal_kg)
  const targetRate = num(p.target_rate)
  const current = num(p.current_avg)
  if (startWeight === null || goal === null || targetRate === null || current === null) return null
  return {
    start: p.start_date,
    startWeight,
    goal,
    targetRate,
    current,
    rate: num(p.rate_kg_wk),
    eta: num(p.eta_weeks),
    tol: num(p.pace_tolerance) ?? 0.25,
    offPace: p.off_pace,
    hint: num(p.budget_hint_kcal),
    weighIns: num(p.weigh_ins_14d) ?? 0,
  }
}

function Loaded({
  wide,
  onPlan,
  today,
  p,
  series,
  pace,
  warnings,
}: {
  wide: boolean
  onPlan?: () => void
  today: string
  p: ProgressRow | null
  series: WeightDailyRow[]
  pace: PaceRow[]
  warnings: WarningRow[]
}) {
  const cut = cutOf(p)
  if (!cut || cut.start > today) {
    return (
      <>
        <Header kicker="The cut" onPlan={onPlan} />
        <div className="flex flex-col items-start gap-2.5 rounded-[22px] bg-[#1C1C1E] p-4">
          <h2 className="m-0 text-xl font-bold leading-[25px] tracking-[-0.012em]">Set your goal to start</h2>
          <div className={`text-[13px] leading-[18px] ${t2}`}>
            Goal weight, rate, budget, protein and the day your cut started. The ring fills from there once you weigh in.
          </div>
          <Link to="/nutrition/plan" className="press flex h-10 items-center rounded-full bg-[rgba(48,209,88,.18)] px-4 font-semibold text-[#30D158]">
            Open Plan
          </Link>
        </div>
      </>
    )
  }
  return <CutView cut={cut} wide={wide} onPlan={onPlan} today={today} series={series} pace={pace} warnings={warnings} />
}

function CutView({
  cut,
  wide,
  onPlan,
  today,
  series,
  pace,
  warnings,
}: {
  cut: Cut
  wide: boolean
  onPlan?: () => void
  today: string
  series: WeightDailyRow[]
  pace: PaceRow[]
  warnings: WarningRow[]
}) {
  const reduced = useReducedMotion()
  const [mode, setMode] = useState<ChartMode>(0)
  const [scrub, setScrub] = useState<number | null>(null)
  const chartRef = useRef<HTMLDivElement>(null)

  const sinceStart = dayIndex(today) - dayIndex(cut.start)
  const week = Math.floor(sinceStart / 7) + 1
  const offPace = cut.offPace !== null

  // The chart window: the last 4 weeks, or since the start when the cut is younger.
  const chart = useMemo<ChartData>(() => {
    const x0 = sinceStart >= 27 ? addDays(today, -27) : cut.start
    const i0 = dayIndex(x0)
    const n = dayIndex(today) - i0 + 1
    const weights: (number | null)[] = Array(n).fill(null)
    const avg: (number | null)[] = Array(n).fill(null)
    const avgAt: (number | null)[] = Array(n).fill(null)
    let carried: number | null = null
    let k = 0
    const rows = series.filter((r) => r.day <= today)
    for (let i = 0; i < n; i += 1) {
      const day = addDays(x0, i)
      while (k < rows.length && rows[k].day <= day) {
        const a = num(rows[k].avg_7d)
        if (a !== null) carried = a
        if (rows[k].day === day) {
          weights[i] = num(rows[k].weight_kg)
          avg[i] = a
        }
        k += 1
      }
      avgAt[i] = carried
    }
    const planByIndex = new Map<number, number>()
    for (const r of pace) {
      const e = num(r.expected_kg)
      if (e !== null) planByIndex.set(dayIndex(r.day) - i0, e)
    }
    const etaDays = cut.eta !== null && cut.eta > 0 ? Math.round(cut.eta * 7) : null
    return {
      n,
      weights,
      avg,
      avgAt,
      expected: (i) => planByIndex.get(i) ?? null,
      goal: cut.goal,
      current: cut.current,
      etaX: etaDays !== null ? n - 1 + etaDays : null,
      etaLabel: etaDays !== null ? shortDate(addDays(today, etaDays)) : null,
      offPace,
      label: (i) => shortDate(addDays(x0, i)),
    }
  }, [cut, today, series, pace, sinceStart, offPace])

  // Fraction of the way from the start weight to the goal.
  const fracOf = (kg: number) => {
    const span = cut.startWeight - cut.goal
    if (span <= 0) return kg <= cut.goal ? 1 : 0
    return Math.max(0, Math.min(1, (cut.startWeight - kg) / span))
  }
  // The plan's weight on a day index; past the pace line's end the plan is at the goal.
  const planAt = (i: number) => chart.expected(i) ?? (i > 0 ? cut.goal : cut.startWeight)

  const day = scrub ?? chart.n - 1
  const kgShown = scrub === null ? cut.current : chart.avgAt[scrub]
  const ring = {
    arc: kgShown === null ? 0 : fracOf(kgShown),
    tick: fracOf(planAt(day)),
    label: scrub === null ? '7-day average' : chart.label(scrub),
    kg: kgShown === null ? '–' : kgShown.toFixed(1),
    pct: kgShown === null ? '' : `${Math.round(fracOf(kgShown) * 100)}% of the way to ${plain(cut.goal)}`,
  }

  const modeTimer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(modeTimer.current), [])
  const openToGoal = () => {
    if (!wide) chartRef.current?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'end' })
    window.clearTimeout(modeTimer.current)
    modeTimer.current = window.setTimeout(() => setMode(1), reduced || wide ? 0 : 250)
  }

  // Plan ETA (shown with an off-pace ETA): when the pace line reaches the goal.
  const planEnd = pace.length ? pace[pace.length - 1].day : null
  const planWeeks = planEnd ? Math.max(0, Math.ceil((dayIndex(planEnd) - dayIndex(today)) / 7)) : null

  const rateTile = (
    <div className="rounded-[22px] bg-[#1C1C1E] px-4 py-3.5">
      <div className={`text-[13px] leading-[18px] ${t2}`}>Rate</div>
      {cut.rate === null ? (
        <>
          <div className="text-[26px] font-semibold leading-8 tracking-[-0.02em] tabular-nums">–</div>
          <div className={`text-[13px] leading-[18px] ${t2}`}>Need 7 weigh-ins · {cut.weighIns} so far</div>
        </>
      ) : (
        <>
          <div className="text-[26px] font-semibold leading-8 tracking-[-0.02em] tabular-nums" style={{ color: offPace ? ORANGE : GREEN }}>
            {cut.rate < 0 ? '↓' : '↑'}
            {Math.abs(cut.rate).toFixed(1)} kg
          </div>
          <div className={`text-[13px] leading-[18px] ${t2}`}>
            plan ↓{plain(cut.targetRate)} · ±{plain(cut.tol)}
          </div>
        </>
      )}
    </div>
  )

  let etaStat: string
  let etaSub: string
  let etaSmall = false
  if (cut.rate === null) {
    etaStat = '–'
    etaSub = "Once there's a rate"
  } else if (cut.eta !== null && cut.eta <= 0) {
    etaStat = 'At goal'
    etaSub = ''
  } else if (cut.eta !== null) {
    const wks = Math.ceil(cut.eta)
    etaStat = `~${wks} ${wks === 1 ? 'wk' : 'wks'}`
    etaSub = `around ${chart.etaLabel}${offPace && planWeeks !== null ? ` · plan ~${planWeeks}` : ''}`
  } else {
    etaStat = 'Not trending down yet'
    etaSub = 'No date until the trend turns'
    etaSmall = true
  }
  const goalTile = (
    <button type="button" className="press flex flex-col justify-start rounded-[22px] bg-[#1C1C1E] px-4 py-3.5 text-left" onClick={openToGoal}>
      <div className={`text-[13px] leading-[18px] ${t2}`}>Goal {plain(cut.goal)} kg ›</div>
      <div
        className={`font-semibold tracking-[-0.02em] tabular-nums ${etaSmall ? 'text-[17px] leading-[22px]' : 'text-[26px] leading-8'}`}
      >
        {etaStat}
      </div>
      <div className={`text-[13px] leading-[18px] ${t2}`}>{etaSub}</div>
    </button>
  )

  const cards = warnings.filter((w) => w.code === 'pace_behind' || w.code === 'pace_ahead' || w.code === 'no_weigh_in')

  return (
    <>
      <Header kicker={`The cut · week ${week}`} onPlan={onPlan} />
      <div className={wide ? 'flex items-center gap-6' : ''}>
        <div className={wide ? 'flex-none' : 'mb-3 flex justify-center'}>
          <GoalRing
            arc={ring.arc}
            tick={ring.tick}
            offPace={offPace}
            scrubbing={scrub !== null}
            label={ring.label}
            kg={ring.kg}
            pct={ring.pct}
          />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div className="grid grid-cols-2 gap-3">
            {rateTile}
            {goalTile}
          </div>
          {cards.map((w) => (
            <WarningCard key={w.code} w={w} hint={cut.hint} />
          ))}
        </div>
      </div>
      <div className={wide ? 'mt-4' : 'mt-3'}>
        <WeightChart
          ref={chartRef}
          data={chart}
          mode={mode}
          onMode={setMode}
          scrub={scrub}
          onScrub={setScrub}
          title={sinceStart < 27 ? 'Since the start' : 'Last 4 weeks'}
          wide={wide}
        />
      </div>
    </>
  )
}

/** Off pace: orange with the fix (the same rule turns the ring and Rate orange). No weigh-in: neutral. */
function WarningCard({ w, hint }: { w: WarningRow; hint: number | null }) {
  const pace = w.code === 'pace_behind' || w.code === 'pace_ahead'
  const n = hint === null ? '–' : fmt(hint)
  const title = w.code === 'pace_behind'
    ? `Budget probably ~${n} kcal too high`
    : w.code === 'pace_ahead'
      ? `Losing faster than planned · budget could be ~${n} kcal higher`
      : cap(w.text)
  const col = pace ? ORANGE : T2
  return (
    <div
      className="flex items-start gap-3 rounded-[22px] px-4 py-3.5"
      style={{ background: pace ? 'rgba(255,159,10,.14)' : '#1C1C1E' }}
    >
      <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden className="mt-px flex-none">
        <circle cx="11" cy="11" r="9.5" fill="none" stroke={col} strokeWidth="2" />
        <path d="M11 6.5v5.5M11 15.2v.3" stroke={col} strokeWidth="2.2" strokeLinecap="round" />
      </svg>
      <div className="min-w-0">
        <div className="font-semibold">{title}</div>
        {pace && <div className={`text-[13px] leading-[18px] ${t2}`}>{cap(w.text)}</div>}
      </div>
    </div>
  )
}
