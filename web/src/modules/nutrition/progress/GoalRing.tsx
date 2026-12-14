// The goal ring: fills from the cut-start weight to the goal. A white tick marks where the
// plan says you should be on that day; falling behind shows as the gap between arc and tick.
import { useEffect } from 'react'
import { motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react'
import { ArcRing, SPRING, springTo } from '../../../ui/motion'
import { GREEN, ORANGE } from '../day/util'

const SIZE = 230
const R = 98
const STROKE = 26
const C = 2 * Math.PI * R

/** While scrubbing, the ring follows the finger with a fast spring (the demo's response 0.22). */
export const FOLLOW_SPRING = { type: 'spring', bounce: 0, visualDuration: 0.2 } as const

export function GoalRing({
  arc,
  tick,
  offPace,
  scrubbing,
  label,
  kg,
  pct,
}: {
  /** Fraction of the way from start to goal (0..1). */
  arc: number
  /** Where the plan says you should be, as the same fraction. */
  tick: number
  offPace: boolean
  scrubbing: boolean
  label: string
  kg: string
  pct: string
}) {
  const reduced = useReducedMotion()
  const transition = scrubbing ? FOLLOW_SPRING : SPRING
  const t = useMotionValue(0)
  const target = Math.max(0, Math.min(1, Number.isFinite(tick) ? tick : 0))
  useEffect(() => {
    springTo(t, target, { reduced, transition })
  }, [t, target, reduced, transition])
  const offset = useTransform(t, (f) => -(C * f - 1.25))

  return (
    <div className="relative" style={{ width: SIZE, height: SIZE }}>
      <ArcRing
        radius={R}
        stroke={STROKE}
        size={SIZE}
        value={arc}
        color={offPace ? ORANGE : GREEN}
        trackColor={offPace ? 'rgba(255,159,10,.18)' : 'rgba(48,209,88,.18)'}
        transition={transition}
      />
      <svg
        width={SIZE}
        height={SIZE}
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        aria-hidden
        className="absolute inset-0"
        style={{ transform: 'rotate(-90deg)' }}
      >
        <motion.circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={R}
          fill="none"
          stroke="#fff"
          strokeWidth={32}
          strokeDasharray="2.5 999"
          style={{ strokeDashoffset: offset }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <div className="text-[13px] leading-[18px] text-[rgba(235,235,245,.6)]">{label}</div>
        <div className="text-[50px] font-semibold leading-[54px] tracking-[-0.04em] tabular-nums">
          {kg}
          <span className="text-[20px] text-[rgba(235,235,245,.6)]"> kg</span>
        </div>
        <div className="text-[13px] leading-[18px] text-[rgba(235,235,245,.6)]">{pct}</div>
      </div>
    </div>
  )
}
