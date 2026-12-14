import { useContext, useEffect, useRef, useState } from 'react'
import { motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react'
import { ToastStateContext, useKit } from './context'
import { springTo } from './springs'
import { useWide } from '../useWide'

/** Show a toast from anywhere under the MotionKitProvider. */
export function useToast(): { show(text: string, undo?: () => void): void } {
  const { show } = useKit()
  return { show }
}

/**
 * The toast host. MotionKitProvider renders it once; it springs up from the bottom,
 * stays 5 s with Undo or 2.5 s without, then drops away.
 */
export function Toast() {
  const msg = useContext(ToastStateContext)
  const { tabBar } = useKit()
  const wide = useWide()
  const reduced = useReducedMotion()
  const shown = useMotionValue(0)
  const [text, setText] = useState('')
  const [undo, setUndo] = useState<(() => void) | null>(null)
  const [visible, setVisible] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const bottom = tabBar ? 'calc(env(safe-area-inset-bottom) + 80px)' : 'calc(env(safe-area-inset-bottom) + 20px)'
  const transform = useTransform(shown, (p) => `translate3d(0, calc(${(1 - p).toFixed(4)} * (100% + ${bottom} + 24px)), 0)`)

  const hide = () => {
    clearTimeout(timer.current)
    setUndo(null)
    springTo(shown, 0, { reduced, onComplete: () => setVisible(false) })
  }

  useEffect(() => {
    if (!msg) return
    setText(msg.text)
    setUndo(() => msg.undo ?? null)
    setVisible(true)
    springTo(shown, 1, { reduced })
    clearTimeout(timer.current)
    timer.current = setTimeout(hide, msg.undo ? 5000 : 2500)
  }, [msg])

  useEffect(() => () => clearTimeout(timer.current), [])

  return (
    <motion.div
      role="status"
      aria-live="polite"
      style={{
        transform,
        bottom,
        visibility: visible ? 'visible' : 'hidden',
        ...(wide ? { left: 16, width: 368 } : { left: 16, right: 16 }),
      }}
      className="fixed z-[60] flex h-[50px] items-center gap-3 rounded-2xl bg-[rgba(58,58,60,.96)] pl-4 pr-1.5 shadow-[0_10px_30px_rgba(0,0,0,.5)] backdrop-blur-[20px] reduced-transparency:bg-[#1C1C1E] reduced-transparency:backdrop-blur-none"
    >
      <span className="min-w-0 flex-1 truncate text-[15px]">{text}</span>
      {undo && (
        <button
          type="button"
          className="h-11 px-3 font-semibold text-[#30D158]"
          onClick={() => {
            const f = undo
            hide()
            f()
          }}
        >
          Undo
        </button>
      )}
    </motion.div>
  )
}
