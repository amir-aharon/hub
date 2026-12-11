import type { ReactNode } from 'react'

export type Tone = 'ok' | 'warn' | 'bad' | 'muted' | 'default'

export const toneText: Record<Tone, string> = {
  ok: 'text-emerald-400',
  warn: 'text-amber-400',
  bad: 'text-rose-400',
  muted: 'text-zinc-500',
  default: 'text-zinc-50',
}

export function Stat({ label, value, sub, tone = 'default', size = 'md' }: {
  label: ReactNode
  value: ReactNode
  sub?: ReactNode
  tone?: Tone
  size?: 'md' | 'lg'
}) {
  return (
    <div className="min-w-0">
      <div className="text-xs text-zinc-400">{label}</div>
      <div
        className={`font-semibold tabular-nums leading-tight ${toneText[tone]} ${
          size === 'lg' ? 'text-5xl' : 'text-2xl'
        }`}
      >
        {value}
      </div>
      {sub && <div className="mt-0.5 text-sm text-zinc-400 tabular-nums">{sub}</div>}
    </div>
  )
}
