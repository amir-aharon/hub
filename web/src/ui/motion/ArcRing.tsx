import { useEffect, useId } from 'react'
import { motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react'
import { springTo } from './springs'

/** Rings fill a little slower than the default spring, as in the demo. */
const RING_SPRING = { type: 'spring', bounce: 0, visualDuration: 0.5 } as const

/**
 * An SVG progress arc from 12 o'clock, clockwise, over a full track. `value` (0..1,
 * clamped) follows a spring, so the ring fills on mount and refills on change.
 * `dashed` draws the arc in dashes (an estimate or pending). `size` sets the box when
 * stacking rings concentrically; it defaults to 2 × radius + stroke.
 */
export function ArcRing({
  radius,
  stroke,
  value,
  color,
  trackColor,
  dashed = false,
  size,
  className,
  transition = RING_SPRING,
}: {
  radius: number
  stroke: number
  value: number
  color: string
  trackColor: string
  dashed?: boolean
  size?: number
  className?: string
  /** The spring the fill follows (default: the ring spring). A scrub passes a faster one. */
  transition?: { type: 'spring'; bounce: number; visualDuration: number }
}) {
  const reduced = useReducedMotion()
  const maskId = 'arc' + useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const box = size ?? radius * 2 + stroke
  const c = box / 2
  const C = 2 * Math.PI * radius
  const target = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0))

  const f = useMotionValue(0)
  useEffect(() => {
    springTo(f, target, { reduced, transition })
  }, [f, target, reduced, transition])

  const dash = useTransform(f, (v) => `${(C * Math.max(0, v)).toFixed(2)} ${C.toFixed(2)}`)
  // A round cap at zero length would still draw a dot.
  const shown = useTransform(f, (v) => (v > 0.001 ? 1 : 0))

  const dashLen = Math.max(2, stroke * 0.6)
  const gapLen = Math.max(2, stroke * 0.64)

  return (
    <svg
      width={box}
      height={box}
      viewBox={`0 0 ${box} ${box}`}
      aria-hidden
      className={className}
      style={{ transform: 'rotate(-90deg)' }}
    >
      <circle cx={c} cy={c} r={radius} fill="none" stroke={trackColor} strokeWidth={stroke} />
      {dashed ? (
        <>
          <mask id={maskId} maskUnits="userSpaceOnUse" x={0} y={0} width={box} height={box}>
            <motion.circle
              cx={c}
              cy={c}
              r={radius}
              fill="none"
              stroke="white"
              strokeWidth={stroke + 2}
              strokeLinecap="butt"
              style={{ strokeDasharray: dash, opacity: shown }}
            />
          </mask>
          <circle
            cx={c}
            cy={c}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeDasharray={`${dashLen} ${gapLen}`}
            mask={`url(#${maskId})`}
          />
        </>
      ) : (
        <motion.circle
          cx={c}
          cy={c}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          style={{ strokeDasharray: dash, opacity: shown }}
        />
      )}
    </svg>
  )
}
