import type { ReactNode } from 'react'
import type { Tone } from './Stat'

const toneClass: Record<Tone, string> = {
  ok: 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30',
  warn: 'bg-amber-500/15 text-amber-300 ring-amber-500/30',
  bad: 'bg-rose-500/15 text-rose-300 ring-rose-500/30',
  muted: 'bg-zinc-800 text-zinc-400 ring-zinc-700',
  default: 'bg-zinc-800 text-zinc-100 ring-zinc-700',
}

export function Badge({ tone = 'default', children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${toneClass[tone]}`}>
      {children}
    </span>
  )
}
