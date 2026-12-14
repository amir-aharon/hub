import { createContext, useContext } from 'react'

export type ToastMessage = { id: number; text: string; undo?: () => void }

export type MotionKit = {
  /** Show a toast; with `undo` it offers Undo and stays 5 s, otherwise 2.5 s. */
  show(text: string, undo?: () => void): void
  /** A sheet reports how far it is presented (0..1); the app behind recedes by the largest. */
  setRecede(id: string, progress: number): void
  /** Lock page scrolling while a sheet is up; returns the unlock. */
  lockScroll(): () => void
  /** True when the bottom tab bar is showing (the toast sits above it). */
  tabBar: boolean
}

export const KitContext = createContext<MotionKit | null>(null)
export const ToastStateContext = createContext<ToastMessage | null>(null)

export function useKit(): MotionKit {
  const kit = useContext(KitContext)
  if (!kit) throw new Error('Motion kit: render inside <MotionKitProvider>')
  return kit
}
