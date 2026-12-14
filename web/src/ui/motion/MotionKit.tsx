import { useCallback, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useReducedMotion } from 'motion/react'
import { KitContext, ToastStateContext } from './context'
import type { MotionKit, ToastMessage } from './context'
import { Toast } from './Toast'
import { useWide } from '../useWide'

const PIN_PROPS = ['bottom', 'left', 'right'] as const

/**
 * Hosts the toast and coordinates sheets: while one is up, `[data-recede]` (the app)
 * shrinks to 0.94, drops 12 px and rounds to 34 px (0.97 / 18 px when wide). Elements
 * marked `[data-recede-pin]` (the fixed tab bar) are kept at the viewport bottom while
 * the transform is on. Render once, near the root, inside <MotionConfig>.
 */
export function MotionKitProvider({ children, tabBar = false }: { children: ReactNode; tabBar?: boolean }) {
  const [toast, setToast] = useState<ToastMessage | null>(null)
  const nextId = useRef(0)
  const wide = useWide()
  const reduced = useReducedMotion()
  const wideRef = useRef(wide)
  wideRef.current = wide
  const reducedRef = useRef(reduced)
  reducedRef.current = reduced

  const progress = useRef(new Map<string, number>())
  const active = useRef<HTMLElement | null>(null)
  const locks = useRef(0)

  const restore = useCallback(() => {
    const el = active.current
    if (!el) return
    active.current = null
    el.style.transform = ''
    el.style.transformOrigin = ''
    el.style.borderRadius = ''
    el.style.clipPath = ''
    el.querySelectorAll<HTMLElement>('[data-recede-pin]').forEach((pin) => PIN_PROPS.forEach((k) => (pin.style[k] = '')))
  }, [])

  const apply = useCallback(() => {
    let p = 0
    progress.current.forEach((v) => (p = Math.max(p, v)))
    if (p <= 0 || reducedRef.current) {
      restore()
      return
    }
    let el = active.current
    if (!el) {
      el = document.querySelector<HTMLElement>('[data-recede]')
      if (!el) return
      // A transform makes the element the box for its fixed children, and the page may be
      // scrolled: scale about the top of the viewport, clip to what's on screen, and pin
      // the tab bar to the viewport bottom by hand.
      const r = el.getBoundingClientRect()
      const vh = window.innerHeight
      const vw = document.documentElement.clientWidth
      el.style.transformOrigin = `50% ${-r.top}px`
      el.dataset.recedeClip = `${-r.top}px 0 ${Math.max(0, r.bottom - vh)}px 0`
      el.querySelectorAll<HTMLElement>('[data-recede-pin]').forEach((pin) => {
        pin.style.bottom = `${r.bottom - vh}px`
        pin.style.left = `${-r.left}px`
        pin.style.right = `${r.right - vw}px`
      })
      active.current = el
    }
    const w = wideRef.current
    el.style.transform = `translate3d(0, ${(p * 12).toFixed(2)}px, 0) scale(${(1 - p * (w ? 0.03 : 0.06)).toFixed(4)})`
    const radius = (p * (w ? 18 : 34)).toFixed(1)
    el.style.borderRadius = `${radius}px`
    el.style.clipPath = `inset(${el.dataset.recedeClip} round ${radius}px)`
  }, [restore])

  const setRecede = useCallback(
    (id: string, p: number) => {
      if (p > 0) progress.current.set(id, Math.min(1, p))
      else progress.current.delete(id)
      apply()
    },
    [apply],
  )

  const lockScroll = useCallback(() => {
    if (locks.current++ === 0) document.documentElement.style.overflow = 'hidden'
    let done = false
    return () => {
      if (done) return
      done = true
      if (--locks.current === 0) document.documentElement.style.overflow = ''
    }
  }, [])

  const show = useCallback((text: string, undo?: () => void) => {
    setToast({ id: ++nextId.current, text, undo })
  }, [])

  const kit = useMemo<MotionKit>(() => ({ show, setRecede, lockScroll, tabBar }), [show, setRecede, lockScroll, tabBar])

  return (
    <KitContext.Provider value={kit}>
      <ToastStateContext.Provider value={toast}>
        {children}
        <Toast />
      </ToastStateContext.Provider>
    </KitContext.Provider>
  )
}
