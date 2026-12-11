import type { ReactNode } from 'react'

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return <div className="py-6 text-center text-sm text-zinc-500">{label}</div>
}

export function ErrorNote({ error }: { error: string | null | undefined }) {
  if (!error) return null
  return (
    <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">{error}</div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="py-4 text-center text-sm text-zinc-500">{children}</div>
}
