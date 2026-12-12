// Small building blocks shared by the drums screens.
import { useEffect, type ReactNode } from 'react'

export function Chip({ on, onClick, children, disabled }: {
  on?: boolean
  onClick?: () => void
  children: ReactNode
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={on}
      className={`rounded-full border px-3 py-1 text-sm transition-colors disabled:opacity-40 ${
        on ? 'border-emerald-500 bg-emerald-500 text-zinc-950' : 'border-zinc-700 text-zinc-200 hover:bg-zinc-800'
      }`}
    >
      {children}
    </button>
  )
}

/** Bottom sheet over the page; closes on backdrop tap or Escape. */
export function Sheet({ title, onClose, children }: { title: ReactNode; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-black/60" onClick={onClose}>
      <div
        role="dialog"
        aria-label={typeof title === 'string' ? title : undefined}
        className="max-h-[88dvh] w-full max-w-xl overflow-y-auto rounded-t-3xl border border-zinc-800 bg-zinc-900 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-zinc-50">{title}</h2>
          <button type="button" onClick={onClose} className="text-sm text-zinc-400" aria-label="Close">
            Close
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function FieldLabel({ children }: { children: ReactNode }) {
  return <div className="mb-1.5 mt-4 text-xs font-semibold uppercase tracking-wider text-zinc-500 first:mt-0">{children}</div>
}

export function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-2 mt-5 flex items-baseline justify-between">
      <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">{children}</h2>
      {aside && <span className="text-xs text-zinc-500">{aside}</span>}
    </div>
  )
}
