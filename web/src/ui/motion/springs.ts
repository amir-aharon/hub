import { animate } from 'motion/react'
import type { AnimationPlaybackControls, MotionValue } from 'motion/react'

/** The default spring: critically damped, no overshoot. */
export const SPRING = { type: 'spring', bounce: 0, visualDuration: 0.35 } as const

/** After a flick (release faster than FLICK_SPEED px/s), a little bounce. */
export const FLICK_SPRING = { type: 'spring', bounce: 0.15, visualDuration: 0.35 } as const

/** Release speed (px/s) above which a gesture counts as a flick. */
export const FLICK_SPEED = 300

/** Where a release at `velocity` (px/s) would coast to: UIScrollView's normal deceleration. */
export function project(velocity: number): number {
  return ((velocity / 1000) * 0.998) / (1 - 0.998)
}

/** Rubber-band an overshoot of `offset` px past an edge, for a view `dimension` px long (c = 0.55). */
export function rubber(offset: number, dimension: number): number {
  const c = 0.55
  const a = Math.abs(offset)
  return (Math.sign(offset) * (a * dimension * c)) / (dimension + c * a)
}

/** The spring to settle with after a release at `velocity` px/s. */
export function springFor(velocity: number) {
  return Math.abs(velocity) > FLICK_SPEED ? FLICK_SPRING : SPRING
}

type SpringTransition = typeof SPRING | typeof FLICK_SPRING | { type: 'spring'; bounce: number; visualDuration: number }

/**
 * Spring a motion value to `to`, carrying `velocity` (units/s). With reduced motion
 * it jumps to the end and completes at once.
 */
export function springTo(
  value: MotionValue<number>,
  to: number,
  opts: { velocity?: number; transition?: SpringTransition; reduced?: boolean | null; onComplete?: () => void } = {},
): AnimationPlaybackControls | undefined {
  if (opts.reduced) {
    value.stop()
    value.set(to)
    opts.onComplete?.()
    return undefined
  }
  return animate(value, to, {
    ...(opts.transition ?? SPRING),
    velocity: opts.velocity ?? 0,
    onComplete: opts.onComplete,
  })
}

/** Release-velocity tracker for pointer gestures (the demo's Tracker): px/s over the last ~100 ms. */
export class VelocityTracker {
  private h: { v: number; t: number }[] = []
  reset(v: number, t: number) {
    this.h = []
    this.add(v, t)
  }
  add(v: number, t: number) {
    this.h.push({ v, t })
    while (this.h.length > 2 && t - this.h[0].t > 100) this.h.shift()
  }
  velocity(now: number): number {
    const h = this.h
    if (h.length < 2) return 0
    const a = h[0]
    const b = h[h.length - 1]
    if (now - b.t > 80) return 0
    const dt = (b.t - a.t) / 1000
    return dt > 0.008 ? (b.v - a.v) / dt : 0
  }
}
