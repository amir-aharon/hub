import { useRef } from 'react'
import type { CSSProperties, MouseEvent, PointerEvent as ReactPointerEvent } from 'react'
import { animate, useMotionValue, useMotionValueEvent, useReducedMotion } from 'motion/react'
import type { MotionValue } from 'motion/react'
import { VelocityTracker, project, rubber, springTo } from './springs'

/** How far the new page starts off-centre before springing in. */
const ENTER = 90

type Drag = { id: number; sx: number; sy: number; x0: number; active: boolean; dead: boolean }

export type PagerBind = {
  onPointerDown(e: ReactPointerEvent<HTMLElement>): void
  onPointerMove(e: ReactPointerEvent<HTMLElement>): void
  onPointerUp(e: ReactPointerEvent<HTMLElement>): void
  onPointerCancel(e: ReactPointerEvent<HTMLElement>): void
  /** Swallows the click that ends a swipe. */
  onClickCapture(e: MouseEvent<HTMLElement>): void
  style: CSSProperties
}

/**
 * Horizontal paging (the day swipe). Spread `bind` on the zone that takes the gesture
 * and put `x` (and `opacity`) on what moves. Swiping left pages next, right pages back;
 * it commits past 30 % of the width, projected, and rubber-bands where it can't go.
 * The new page springs in from the side it came from; with reduced motion it cross-fades.
 */
export function usePager({
  canPrev,
  canNext,
  onPrev,
  onNext,
}: {
  canPrev: boolean
  canNext: boolean
  onPrev: () => void
  onNext: () => void
}): { bind: PagerBind; x: MotionValue<number>; opacity: MotionValue<number> } {
  const reduced = useReducedMotion()
  const x = useMotionValue(0)
  const opacity = useMotionValue(1)
  const fading = useRef(false)
  const drag = useRef<Drag | null>(null)
  const tracker = useRef(new VelocityTracker())
  const dragged = useRef(0)
  const latest = useRef({ canPrev, canNext, onPrev, onNext, reduced })
  latest.current = { canPrev, canNext, onPrev, onNext, reduced }

  useMotionValueEvent(x, 'change', (v) => {
    if (!fading.current) opacity.set(1 - Math.min(1, Math.abs(v) / 300) * 0.6)
  })

  const commit = (dir: 1 | -1, v: number) => {
    const l = latest.current
    if (dir === 1) l.onNext()
    else l.onPrev()
    if (l.reduced) {
      x.stop()
      fading.current = true
      x.set(0)
      opacity.set(0.4)
      animate(opacity, 1, { duration: 0.2, ease: 'easeOut', onComplete: () => (fading.current = false) })
      return
    }
    // Later pages come in from the right, earlier from the left.
    x.set(dir * ENTER)
    springTo(x, 0, { velocity: v })
  }

  const bind: PagerBind = {
    onPointerDown(e) {
      const grabbed = x.isAnimating()
      x.stop()
      drag.current = { id: e.pointerId, sx: e.clientX, sy: e.clientY, x0: x.get(), active: grabbed, dead: false }
      tracker.current.reset(x.get(), e.timeStamp)
      if (grabbed) e.currentTarget.setPointerCapture(e.pointerId)
    },
    onPointerMove(e) {
      const d = drag.current
      if (!d || d.dead || e.pointerId !== d.id) return
      let dx = e.clientX - d.sx
      const dy = e.clientY - d.sy
      if (!d.active) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return
        if (Math.abs(dy) > Math.abs(dx)) {
          d.dead = true
          return
        }
        d.active = true
        d.sx = e.clientX
        dx = 0
        e.currentTarget.setPointerCapture(e.pointerId)
      }
      let next = d.x0 + dx
      const { canPrev: cp, canNext: cn } = latest.current
      if ((next < 0 && !cn) || (next > 0 && !cp)) next = rubber(next, e.currentTarget.offsetWidth)
      x.set(next)
      tracker.current.add(next, e.timeStamp)
    },
    onPointerUp(e) {
      const d = drag.current
      if (!d || e.pointerId !== d.id) return
      drag.current = null
      if (!d.active) return
      dragged.current = performance.now()
      const v = tracker.current.velocity(e.timeStamp)
      const p = x.get() + project(v)
      const W = e.currentTarget.offsetWidth
      const l = latest.current
      if (p > W * 0.3 && l.canPrev) commit(-1, v)
      else if (p < -W * 0.3 && l.canNext) commit(1, v)
      else springTo(x, 0, { reduced: l.reduced, velocity: v })
    },
    onPointerCancel(e) {
      bind.onPointerUp(e)
    },
    onClickCapture(e) {
      if (performance.now() - dragged.current < 250) {
        e.preventDefault()
        e.stopPropagation()
      }
    },
    style: { touchAction: 'pan-y', userSelect: 'none' },
  }

  return { bind, x, opacity }
}
