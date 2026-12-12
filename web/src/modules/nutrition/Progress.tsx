import { useMemo, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Scatter, Tooltip, XAxis, YAxis,
} from 'recharts'
import { Card, ErrorNote, Loading, Stat } from '../../ui'
import {
  NO_WEIGH_INS, dayIndex, formatEta, formatRate, fromDayIndex, int, kg, num, shortDate,
} from '../../lib/format'
import { usePaceLine, useProgress, useWarnings, useWeightSeries, type PaceRow, type WeightDailyRow } from './queries'
import { Warnings } from './Warnings'

export default function Progress() {
  const progress = useProgress()
  const series = useWeightSeries()
  const pace = usePaceLine()
  const warnings = useWarnings()

  const p = progress.data
  const currentAvg = num(p?.current_avg)
  const latest = num(p?.latest_weight)
  const rate = num(p?.rate_kg_wk)
  const goal = num(p?.goal_kg)
  const targetRate = num(p?.target_rate)
  const hint = num(p?.budget_hint_kcal)
  const eta = formatEta(p?.eta_weeks, rate, goal)
  const noWeighIns = latest === null && currentAvg === null

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold text-zinc-50">Progress</h1>
      <ErrorNote error={progress.error ?? series.error ?? pace.error ?? warnings.error} />

      {progress.loading && !p ? (
        <Card><Loading /></Card>
      ) : !p ? (
        <Card>
          <p className="text-sm text-zinc-400">
            No targets set yet. Set a goal and rate in{' '}
            <Link to="/nutrition/edit" className="text-emerald-400 underline">Edit</Link> or by chat.
          </p>
        </Card>
      ) : noWeighIns ? (
        <Card>
          <p className="text-zinc-300">{NO_WEIGH_INS}</p>
          {goal !== null && <p className="mt-1 text-sm text-zinc-500">Goal {kg(goal)} kg</p>}
        </Card>
      ) : (
        <Card>
          <div className="grid grid-cols-2 gap-4">
            <Stat
              label="7-day avg"
              value={currentAvg === null ? '–' : kg(currentAvg)}
              sub={latest !== null && p?.latest_day ? `last ${kg(latest)} · ${shortDate(p.latest_day)}` : undefined}
            />
            <Stat
              label="Rate"
              value={rate === null ? '–' : formatRate(rate)}
              tone={rate === null ? 'muted' : rate < 0 ? 'ok' : 'bad'}
              sub={rate === null ? formatRate(null) : targetRate !== null ? `target ↓${targetRate.toFixed(1)}/wk` : undefined}
            />
          </div>
          <div className="mt-4 border-t border-zinc-800 pt-3 text-sm">
            <span className="text-zinc-400">ETA </span>
            <span className={`font-medium ${eta === 'not losing' ? 'text-amber-400' : 'text-zinc-100'}`}>
              {eta ?? (goal === null ? 'no goal set' : '–')}
            </span>
          </div>
        </Card>
      )}

      {hint !== null && (
        <Card title="Budget check">
          <p className="text-sm text-zinc-200">
            Budget probably <span className="font-semibold text-amber-300">~{int(hint)} kcal</span> too high.
          </p>
          <p className="mt-1 text-xs text-zinc-500">A hint from the scale. The budget changes only when you change the target.</p>
        </Card>
      )}

      <Card title="Weight">
        {series.loading && !series.data ? (
          <Loading />
        ) : (
          <WeightChart weights={series.data ?? []} pace={pace.data ?? []} goal={goal} />
        )}
      </Card>

      <Warnings rows={warnings.data} />
    </div>
  )
}

type Point = { x: number; weight?: number; avg?: number; pace?: number }

function WeightChart({ weights, pace, goal }: { weights: WeightDailyRow[]; pace: PaceRow[]; goal: number | null }) {
  const { points, domainX, domainY } = useMemo(() => {
    const byX = new Map<number, Point>()
    const get = (x: number) => {
      let p = byX.get(x)
      if (!p) byX.set(x, (p = { x }))
      return p
    }
    for (const w of weights) {
      const x = dayIndex(w.day)
      const wt = num(w.weight_kg)
      const avg = num(w.avg_7d)
      if (wt !== null) get(x).weight = wt
      if (avg !== null) get(x).avg = avg
    }
    const xs = [...byX.keys()]
    if (xs.length === 0) return { points: [] as Point[], domainX: [0, 1] as [number, number], domainY: [0, 1] as [number, number] }
    const minX = Math.min(...xs)
    const maxX = Math.max(...xs)
    // Clip the pace line to the weigh-in window so a long runway to goal doesn't squash the chart.
    for (const r of pace) {
      const x = dayIndex(r.day)
      const v = num(r.expected_kg)
      if (v !== null && x >= minX && x <= maxX) get(x).pace = v
    }
    const pts = [...byX.values()].sort((a, b) => a.x - b.x)
    const ys = pts.flatMap((p) => [p.weight, p.avg, p.pace]).filter((v): v is number => v !== undefined)
    if (goal !== null) ys.push(goal)
    const lo = Math.floor(Math.min(...ys) - 0.5)
    const hi = Math.ceil(Math.max(...ys) + 0.5)
    return { points: pts, domainX: [minX, maxX] as [number, number], domainY: [lo, hi] as [number, number] }
  }, [weights, pace, goal])

  if (points.length === 0) return <p className="py-6 text-center text-sm text-zinc-500">{NO_WEIGH_INS}</p>

  return (
    <div>
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: -20 }}>
            <CartesianGrid stroke="#27272a" vertical={false} />
            <XAxis
              dataKey="x"
              type="number"
              domain={domainX}
              tickFormatter={(x: number) => shortDate(fromDayIndex(x))}
              tick={{ fill: '#71717a', fontSize: 11 }}
              stroke="#3f3f46"
              tickCount={5}
              allowDecimals={false}
            />
            <YAxis
              domain={domainY}
              tick={{ fill: '#71717a', fontSize: 11 }}
              stroke="#3f3f46"
              allowDecimals={false}
              width={48}
            />
            <Tooltip
              contentStyle={{ background: '#18181b', border: '1px solid #3f3f46', borderRadius: 8, fontSize: 12 }}
              labelStyle={{ color: '#a1a1aa' }}
              labelFormatter={(x) => shortDate(fromDayIndex(Number(x)))}
              formatter={(v, name) => [kg(v), String(name)]}
            />
            {goal !== null && (
              <ReferenceLine
                y={goal}
                stroke="#10b981"
                strokeDasharray="2 4"
                label={{ value: `goal ${kg(goal)}`, fill: '#10b981', fontSize: 11, position: 'insideBottomRight' }}
              />
            )}
            <Line name="pace" dataKey="pace" stroke="#a1a1aa" strokeDasharray="6 4" strokeWidth={1.5} dot={false} connectNulls isAnimationActive={false} />
            <Line name="7-day avg" dataKey="avg" stroke="#38bdf8" strokeWidth={2.5} dot={false} connectNulls isAnimationActive={false} />
            <Scatter name="weight" dataKey="weight" fill="#e4e4e7" shape={<Dot />} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-400">
        <Legend swatch={<span className="h-1.5 w-1.5 rounded-full bg-zinc-200" />}>weigh-in</Legend>
        <Legend swatch={<span className="h-0.5 w-4 rounded bg-sky-400" />}>7-day avg</Legend>
        <Legend swatch={<span className="h-0 w-4 border-t-2 border-dashed border-zinc-400" />}>goal pace</Legend>
        {goal !== null && <Legend swatch={<span className="h-0 w-4 border-t-2 border-dotted border-emerald-500" />}>goal</Legend>}
      </div>
    </div>
  )
}

function Dot(props: { cx?: number; cy?: number }) {
  if (props.cx == null || props.cy == null) return null
  return <circle cx={props.cx} cy={props.cy} r={2.5} fill="#e4e4e7" fillOpacity={0.8} />
}

function Legend({ swatch, children }: { swatch: ReactNode; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      {swatch}
      {children}
    </span>
  )
}
