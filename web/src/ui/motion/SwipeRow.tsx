import { useEffect, useRef } from 'react'
import type { KeyboardEvent, PointerEvent as ReactPointerEvent, ReactNode } from 'react'
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react'
import { SPRING, VelocityTracker, project, rubber, springFor, springTo } from './springs'

/** How far an open row rests, showing Delete. */
const OPEN = -88

/** At most one row is open; touching another closes it. */
let openRow: { close: () => void } | null = null

type Drag = { id: number; sx: number; sy: number; x0: number; active: boolean; dead: boolean }

/**
 * A list row that swipes left to reveal Delete (rests at −88 px) and deletes when
 * dragged past 55 % of its width. It rubber-bands to the right; a vertical move hands
 * the gesture to the list so it scrolls. Tap calls onTap (or closes an open row).
 * On delete the row slides out, collapses, then calls onDelete.
 */
export function SwipeRow({
  onDelete,
  onTap,
  children,
  label = 'Delete',
  neutral = false,
  collapse = true,
}: {
  onDelete: () => void
  onTap: () => void
  children: ReactNode
  /** The revealed action's name (default Delete). */
  label?: string
  /** Grey instead of red, for actions that aren't destructive (Hide). */
  neutral?: boolean
  /** false: the action springs the row back closed instead of sliding it out and collapsing it (the row stays in the list). */
  collapse?: boolean
}) {
  const reduced = useReducedMotion()
  const x = useMotionValue(0)
  // Hidden at rest: when the list is scaled (a sheet is up), its red edge would bleed through.
  const delOpacity = useTransform(x, (v) => (v < -0.5 ? 1 : 0))
  const wrap = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)
  const tracker = useRef(new VelocityTracker())
  const dragged = useRef(0)
  const deleting = useRef(false)
  /** collapse=false: set while the row springs back, so a double tap fires onDelete once. */
  const springing = useRef(false)
  const self = useRef({ close: () => {} })
  self.current.close = () => void springTo(x, 0, { reduced })

  useEffect(
    () => () => {
      if (openRow === self.current) openRow = null
    },
    [],
  )

  const setOpen = (isOpen: boolean) => {
    if (isOpen) openRow = self.current
    else if (openRow === self.current) openRow = null
  }

  const remove = (velocity = 0) => {
    const el = wrap.current
    if (!el || deleting.current) return
    if (!collapse) {
      if (springing.current) return
      springing.current = true
      setOpen(false)
      springTo(x, 0, { reduced, velocity, onComplete: () => (springing.current = false) })
      onDelete()
      return
    }
    deleting.current = true
    setOpen(false)
    springTo(x, -el.offsetWidth, {
      reduced,
      velocity,
      onComplete: () => {
        if (reduced) {
          onDelete()
          return
        }
        animate(el.offsetHeight, 0, {
          ...SPRING,
          visualDuration: 0.3,
          onUpdate: (h) => (el.style.height = `${Math.max(0, h)}px`),
          onComplete: onDelete,
        })
      },
    })
  }

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (deleting.current) return
    if (openRow && openRow !== self.current) {
      openRow.close()
      openRow = null
    }
    const grabbed = x.isAnimating()
    x.stop()
    springing.current = false
    drag.current = { id: e.pointerId, sx: e.clientX, sy: e.clientY, x0: x.get(), active: grabbed, dead: false }
    tracker.current.reset(x.get(), e.timeStamp)
    if (grabbed) e.currentTarget.setPointerCapture(e.pointerId)
  }

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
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
      d.x0 = x.get()
      dx = 0
      e.currentTarget.setPointerCapture(e.pointerId)
    }
    let next = d.x0 + dx
    if (next > 0) next = rubber(next, wrap.current?.offsetWidth ?? 320)
    x.set(next)
    tracker.current.add(next, e.timeStamp)
  }

  const onPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d || e.pointerId !== d.id) return
    drag.current = null
    if (!d.active) return
    dragged.current = performance.now()
    const v = tracker.current.velocity(e.timeStamp)
    const W = wrap.current?.offsetWidth ?? 320
    if (x.get() < -W * 0.55) {
      remove(v)
      return
    }
    const target = x.get() + project(v) < OPEN / 2 ? OPEN : 0
    springTo(x, target, { reduced, velocity: v, transition: springFor(v) })
    setOpen(target !== 0)
  }

  const tap = () => {
    if (deleting.current) return
    if (performance.now() - dragged.current < 200) return
    if (x.get() < -2) {
      springTo(x, 0, { reduced })
      setOpen(false)
      return
    }
    onTap()
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      tap()
    }
  }

  return (
    <div ref={wrap} className="relative overflow-hidden">
      <motion.button
        type="button"
        tabIndex={-1}
        style={{ opacity: delOpacity }}
        className={`absolute inset-y-0 right-0 flex w-full items-center justify-end ${neutral ? 'bg-[#636366]' : 'bg-[#FF453A]'} pr-6 font-semibold text-white`}
        onClick={() => remove()}
      >
        {label}
      </motion.button>
      <motion.div
        role="button"
        tabIndex={0}
        style={{ x, touchAction: 'pan-y' }}
        className="relative w-full cursor-pointer select-none bg-[#1C1C1E]"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onClick={tap}
        onKeyDown={onKeyDown}
      >
        {children}
      </motion.div>
    </div>
  )
}
