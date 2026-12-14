// The weight chart, hand-drawn in SVG (the demo's drawChart()): weigh-in dots, the 7-day
// average in cyan, the plan as a ±0.25 kg band, the goal dashed, and in To goal the dashed
// projection with its date. One spring (0 = Last 4 weeks, 1 = To goal) zooms both axes.
// Dragging across it scrubs: the parent moves the ring to that day.
import { forwardRef, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { useMotionValue, useMotionValueEvent, useReducedMotion } from 'motion/react'
import { Segmented, springTo } from '../../../ui/motion'
import type { SegmentedOption } from '../../../ui/motion'
import { CYAN, GREEN, ORANGE, T2 } from '../day/util'
import { MARGIN, chartScale } from './chartScale'

export type ChartMode = 0 | 1

/** Everything the chart draws, by day index (0 = the chart's first day, n − 1 = today). */
export type ChartData = {
  n: number
  /** The day's first weigh-in, or null. */
  weights: (number | null)[]
  /** avg_7d on days with a weigh-in, null otherwise (the line joins these). */
  avg: (number | null)[]
  /** The latest avg_7d at or before each day (the scrub reads this). */
  avgAt: (number | null)[]
  /** The plan's expected weight at day index i (may run past today), or null past its end. */
  expected: (i: number) => number | null
  goal: number
  current: number
  /** Day index where this pace reaches the goal, or null (no projection). */
  etaX: number | null
  etaLabel: string | null
  offPace: boolean
  /** "Nov 17" for day index i. */
  label: (i: number) => string
}

const MODES: readonly SegmentedOption<ChartMode>[] = [
  { value: 0, label: 'Last 4 weeks' },
  { value: 1, label: 'To goal' },
]

/** The zoom spring (the demo's response 0.55): a touch slower than the default, it moves a lot. */
const ZOOM_SPRING = { type: 'spring', bounce: 0, visualDuration: 0.55 } as const

const lerp = (a: number, b: number, t: number) => a + (b - a) * t

export const WeightChart = forwardRef<
  HTMLDivElement,
  {
    data: ChartData
    mode: ChartMode
    onMode: (m: ChartMode) => void
    scrub: number | null
    onScrub: (i: number | null) => void
    title: string
    wide?: boolean
  }
>(function WeightChart({ data, mode, onMode, scrub, onScrub, title, wide = false }, ref) {
  const reduced = useReducedMotion()
  const height = wide ? 260 : 230

  // Draw at the real pixel width, so text stays 11 px whatever the column.
  const boxRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(wide ? 580 : 320)
  useLayoutEffect(() => {
    const el = boxRef.current
    if (!el) return
    const measure = () => {
      const w = Math.round(el.getBoundingClientRect().width)
      if (w > 0) setWidth(w)
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // One spring value drives both axes.
  const zoom = useMotionValue<number>(mode)
  const [t, setT] = useState<number>(mode)
  useMotionValueEvent(zoom, 'change', (v) => setT(v))
  useEffect(() => {
    springTo(zoom, mode, { reduced, transition: ZOOM_SPRING })
  }, [zoom, mode, reduced])

  const { n } = data
  const xEndGoal = data.etaX !== null ? data.etaX + 4 : n - 1
  const tc = Math.max(0, Math.min(1.05, t))
  const xMax = lerp(n - 1, xEndGoal, tc)

  // y range: the weigh-ins and the plan over the visible days, padded to whole kg.
  const vals: number[] = data.weights.filter((v): v is number => v !== null)
  const e0 = data.expected(0)
  const eN = data.expected(n - 1)
  if (e0 !== null) vals.push(e0)
  if (eN !== null) vals.push(eN - 0.3)
  if (vals.length === 0) vals.push(data.current)
  const lo = Math.floor(Math.min(...vals) - 0.3)
  const hi = Math.ceil(Math.max(...vals) + 0.3)
  const yMin = lerp(lo, Math.min(lo, data.goal - 0.6), tc)
  const yMax = hi
  const s = chartScale({ width, height, xMax, yMin, yMax })
  const { L, R, T, B } = MARGIN
  const statusCol = data.offPace ? ORANGE : GREEN
  const far = tc > 0.5 && data.etaX !== null
  const yStep = tc > 0.5 && n >= 7 ? 2 : 1

  const grid: number[] = []
  for (let k = Math.ceil(yMin); k <= Math.floor(yMax); k += 1) if (yStep === 1 || k % 2 === 0) grid.push(k)

  // Plan band, ±0.25 kg around the pace line.
  const end = Math.max(n - 1, Math.ceil(xMax))
  const top: string[] = []
  const bot: string[] = []
  for (let i = 0; i <= end; i += 1) {
    const e = data.expected(i)
    if (e === null) continue
    top.push(`${s.x(i).toFixed(1)},${s.y(e + 0.25).toFixed(1)}`)
    bot.unshift(`${s.x(i).toFixed(1)},${s.y(e - 0.25).toFixed(1)}`)
  }

  const dots = data.weights
    .map((v, i) => (v === null ? '' : `M${(s.x(i) - 2.2).toFixed(1)} ${s.y(v).toFixed(1)}a2.2 2.2 0 1 0 4.4 0a2.2 2.2 0 1 0 -4.4 0`))
    .join('')
  let line = ''
  data.avg.forEach((v, i) => {
    if (v === null) return
    line += `${line ? 'L' : 'M'}${s.x(i).toFixed(1)} ${s.y(v).toFixed(1)}`
  })

  const labels: [number, string, 'start' | 'end'][] = [
    [0, data.label(0), 'start'],
    far && data.etaLabel ? [xEndGoal - 4, data.etaLabel, 'end'] : [n - 1, data.label(n - 1), 'end'],
  ]

  // Scrub: pointer down (or a hovering mouse) picks the nearest day; release springs back.
  const svgRef = useRef<SVGSVGElement>(null)
  const down = useRef(false)
  /** Touch/pen: where the press started; the scrub begins only on horizontal intent. */
  const start = useRef<{ x: number; y: number } | null>(null)
  const at = (e: ReactPointerEvent) => {
    const el = svgRef.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const px = ((e.clientX - r.left) / r.width) * width
    const z = Math.max(0, Math.min(1, zoom.get()))
    const cur = chartScale({ width, height, xMax: lerp(n - 1, xEndGoal, z), yMin, yMax })
    const i = Math.max(0, Math.min(n - 1, cur.indexAt(px)))
    if (i !== scrub) onScrub(i)
  }
  const capture = (e: ReactPointerEvent<SVGSVGElement>) => {
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // No active pointer (synthetic events): the scrub still works without capture.
    }
  }
  const finish = () => {
    down.current = false
    start.current = null
    onScrub(null)
  }

  const scrubKg = scrub !== null ? data.avgAt[scrub] : null
  const scrubW = scrub !== null ? data.weights[scrub] : null

  return (
    <div ref={ref} className="scroll-mb-28 rounded-[22px] bg-[#1C1C1E] px-3 pb-3 pt-3.5">
      <div className="flex items-baseline justify-between gap-2 px-1">
        <h2 className="m-0 text-xl font-bold leading-[25px] tracking-[-0.012em]">{mode === 1 ? 'To goal' : title}</h2>
        <span className="text-[13px] leading-[18px] tabular-nums" style={{ color: T2 }}>
          {scrub === null ? '' : scrubW === null ? 'no weigh-in' : `${scrubW.toFixed(1)} kg weigh-in`}
        </span>
      </div>
      <div ref={boxRef} className="mt-2">
        <svg
          ref={svgRef}
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          className="block cursor-crosshair select-none"
          style={{ touchAction: 'pan-y', WebkitUserSelect: 'none' }}
          role="img"
          aria-label="Weight chart: drag to see a day"
          onPointerDown={(e) => {
            if (e.pointerType === 'mouse') {
              down.current = true
              capture(e)
              at(e)
            } else start.current = { x: e.clientX, y: e.clientY }
          }}
          onPointerMove={(e) => {
            if (!down.current && start.current) {
              // A vertical drag is a page scroll: leave the ring alone.
              const dx = Math.abs(e.clientX - start.current.x)
              const dy = Math.abs(e.clientY - start.current.y)
              if (dx > 6 && dx > dy) {
                down.current = true
                capture(e)
                at(e)
              }
              return
            }
            if (down.current || e.pointerType === 'mouse') at(e)
          }}
          onPointerUp={finish}
          onPointerCancel={finish}
          onPointerLeave={() => {
            if (!down.current) finish()
          }}
        >
          {grid.map((k) => (
            <g key={k}>
              <line x1={L} x2={width - R} y1={s.y(k)} y2={s.y(k)} stroke="rgba(84,84,88,.5)" />
              <text x={width - R + 6} y={s.y(k) + 4} fill={T2} fontSize={11}>
                {k}
              </text>
            </g>
          ))}
          {top.length > 1 && <polygon points={top.concat(bot).join(' ')} fill="rgba(48,209,88,.14)" />}
          <line
            x1={L}
            x2={width - R}
            y1={s.y(data.goal)}
            y2={s.y(data.goal)}
            stroke={GREEN}
            strokeWidth={1.5}
            strokeDasharray="2 4"
            opacity={Math.min(1, tc)}
          />
          {data.etaX !== null && (
            <g opacity={Math.min(1, tc)}>
              <line
                x1={s.x(n - 1)}
                y1={s.y(data.current)}
                x2={s.x(data.etaX)}
                y2={s.y(data.goal)}
                stroke={statusCol}
                strokeWidth={2}
                strokeDasharray="4 5"
              />
              <circle cx={s.x(data.etaX)} cy={s.y(data.goal)} r={4} fill={statusCol} />
              <text
                x={Math.min(s.x(data.etaX), width - R - 4)}
                y={s.y(data.goal) - 9}
                textAnchor="end"
                fill={statusCol}
                fontSize={11}
                fontWeight={600}
              >
                {data.etaLabel}
              </text>
            </g>
          )}
          <path d={dots} fill="rgba(235,235,245,.5)" />
          <path d={line} fill="none" stroke={CYAN} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
          {scrub !== null && (
            <g>
              <line x1={s.x(scrub)} x2={s.x(scrub)} y1={T} y2={height - B} stroke={T2} />
              {scrubKg !== null && <circle cx={s.x(scrub)} cy={s.y(scrubKg)} r={5.5} fill={CYAN} stroke="#1C1C1E" strokeWidth={2.5} />}
            </g>
          )}
          {labels.map(([i, txt, anchor]) => (
            <text key={anchor} x={s.x(i)} y={height - 6} textAnchor={anchor} fill={T2} fontSize={11}>
              {txt}
            </text>
          ))}
        </svg>
      </div>
      <div className="mx-1 mt-2.5">
        <Segmented options={MODES} value={mode} onChange={onMode} />
      </div>
      <div className="px-1 pt-2.5 text-[13px] leading-[18px]" style={{ color: T2 }}>
        {data.etaX !== null
          ? 'Band: where the plan says you should be. Dashed: where this pace lands.'
          : "Band: where the plan says you should be. No projection until there's a downward rate."}
      </div>
    </div>
  )
})
