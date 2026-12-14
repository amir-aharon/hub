import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent, ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { motion, useMotionValue, useMotionValueEvent, useReducedMotion, useTransform } from 'motion/react'
import { useKit } from './context'
import { SPRING, VelocityTracker, project, rubber, springFor, springTo } from './springs'
import { useWide } from '../useWide'

/** A long sheet scrolls; then it drags only from this top band. */
const GRAB_BAND = 56

type Drag = { id: number; sy: number; y0: number; active: boolean }

/**
 * A bottom sheet. It portals to body, rises on a spring, and drags down to dismiss
 * (it closes when the release, projected, passes half its height). The app behind
 * recedes and a scrim dims to 0.45. Centered at 480 px when wide.
 */
export function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean
  onClose: () => void
  title?: string
  children: ReactNode
}) {
  const kit = useKit()
  const wide = useWide()
  const reduced = useReducedMotion()
  const id = useId()
  const titleId = useId()

  const [mounted, setMounted] = useState(open)
  const [scrolls, setScrolls] = useState(false)
  // While a pointer is down on a draggable part of the sheet, a mouse drag mustn't select text.
  const [dragging, setDragging] = useState(false)
  const panel = useRef<HTMLDivElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const H = useRef(800)
  const y = useMotionValue(typeof window === 'undefined' ? 2000 : window.innerHeight)
  const openRef = useRef(open)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const shown = useRef(false)
  const closing = useRef(false)
  const drag = useRef<Drag | null>(null)
  const tracker = useRef(new VelocityTracker())
  const returnFocus = useRef<HTMLElement | null>(null)

  const progress = (v: number) => Math.max(0, Math.min(1, 1 - v / H.current))
  const scrimOpacity = useTransform(y, (v) => progress(v) * 0.45)
  useMotionValueEvent(y, 'change', (v) => kit.setRecede(id, progress(v)))

  const measure = () => {
    if (panel.current) H.current = panel.current.offsetHeight + 16
  }

  const present = () => {
    measure()
    if (!shown.current && !y.isAnimating()) y.set(H.current)
    shown.current = true
    springTo(y, 0, { reduced })
  }

  const dismiss = (velocity = 0) => {
    closing.current = true
    if (panel.current?.contains(document.activeElement)) (document.activeElement as HTMLElement).blur()
    springTo(y, H.current, {
      reduced,
      velocity,
      transition: velocity ? springFor(velocity) : SPRING,
      onComplete: () => {
        shown.current = false
        // Next frame, so a close the parent is just committing (or a reduced-motion jump) lands first.
        requestAnimationFrame(() => {
          closing.current = false
          if (!openRef.current) setMounted(false)
          else present()
        })
      },
    })
  }

  useLayoutEffect(() => {
    openRef.current = open
    if (open) {
      closing.current = false
      if (!mounted) {
        setMounted(true)
        return
      }
      present()
    } else if (mounted && !closing.current) {
      dismiss()
    }
    // present/dismiss read refs only
  }, [open, mounted])

  // Scroll lock, focus, Escape, and size tracking while mounted.
  useEffect(() => {
    if (!mounted) return
    const unlock = kit.lockScroll()
    returnFocus.current = document.activeElement as HTMLElement | null
    panel.current?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && openRef.current) onCloseRef.current()
    }
    window.addEventListener('keydown', onKey)
    const check = () => {
      const b = body.current
      if (b) setScrolls(b.scrollHeight > b.clientHeight + 2)
      if (shown.current && !y.isAnimating() && !drag.current) measure()
    }
    const ro = new ResizeObserver(check)
    if (body.current) {
      ro.observe(body.current)
      if (body.current.firstElementChild) ro.observe(body.current.firstElementChild)
    }
    check()
    return () => {
      unlock()
      window.removeEventListener('keydown', onKey)
      ro.disconnect()
      kit.setRecede(id, 0)
      returnFocus.current?.focus?.({ preventScroll: true })
    }
  }, [mounted])

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as Element).closest('input, textarea, select, [contenteditable="true"]')) return
    const el = panel.current
    const b = body.current
    if (!el || !b) return
    const nearTop = e.clientY - el.getBoundingClientRect().top < GRAB_BAND
    if (!nearTop && b.scrollHeight > b.clientHeight + 2) return
    const grabbed = y.isAnimating()
    y.stop()
    drag.current = { id: e.pointerId, sy: e.clientY, y0: y.get(), active: grabbed }
    setDragging(true)
    tracker.current.reset(y.get(), e.timeStamp)
    if (grabbed) el.setPointerCapture(e.pointerId)
  }

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d || e.pointerId !== d.id) return
    let dy = e.clientY - d.sy
    if (!d.active) {
      if (Math.abs(dy) < 8) return
      d.active = true
      d.sy = e.clientY
      d.y0 = y.get()
      dy = 0
      panel.current?.setPointerCapture(e.pointerId)
    }
    let next = d.y0 + dy
    if (next < 0) next = rubber(next, H.current)
    y.set(next)
    tracker.current.add(next, e.timeStamp)
  }

  const onPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d || e.pointerId !== d.id) return
    drag.current = null
    setDragging(false)
    if (!d.active) return
    const v = tracker.current.velocity(e.timeStamp)
    const close = y.get() + project(v) > H.current * 0.5
    if (close) {
      dismiss(v)
      onCloseRef.current()
    } else {
      springTo(y, 0, { reduced, velocity: v, transition: springFor(v) })
    }
  }

  if (!mounted) return null

  return createPortal(
    <>
      <motion.div
        aria-hidden
        className="fixed inset-0 z-40 bg-black"
        style={{ opacity: scrimOpacity, pointerEvents: open ? 'auto' : 'none' }}
        onClick={() => {
          if (openRef.current) onCloseRef.current()
        }}
      />
      <motion.div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        tabIndex={-1}
        style={{
          y,
          touchAction: 'none',
          maxHeight: 'min(640px, calc(100dvh - env(safe-area-inset-top) - 16px))',
          ...(wide ? { left: '50%', width: 480, marginLeft: -240 } : { left: 8, right: 8 }),
        }}
        className={`fixed bottom-2 z-50 flex flex-col overflow-hidden rounded-[40px] border-t-[0.5px] border-white/[0.16] bg-[rgba(44,44,46,.96)] px-[18px] pb-[max(20px,env(safe-area-inset-bottom))] pt-2 shadow-[0_24px_70px_rgba(0,0,0,.7)] outline-none backdrop-blur-[30px] backdrop-saturate-[1.6] reduced-transparency:bg-[#1C1C1E] reduced-transparency:backdrop-blur-none${dragging ? ' select-none' : ''}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <div className="mx-auto h-[5px] w-9 shrink-0 select-none rounded-[3px] bg-[rgba(235,235,245,.3)]" />
        {title && (
          <h2 id={titleId} className="mt-3 shrink-0 select-none px-1 text-[22px] font-bold leading-7">
            {title}
          </h2>
        )}
        <div
          ref={body}
          className="-mx-1 min-h-0 flex-auto overflow-y-auto px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          style={{ touchAction: scrolls ? 'pan-y' : 'none', overscrollBehavior: 'contain' }}
        >
          <div>{children}</div>
        </div>
      </motion.div>
    </>,
    document.body,
  )
}
