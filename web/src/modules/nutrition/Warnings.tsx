import type { WarningRow } from './queries'

/** Every active warning as text, most important first (rows arrive sorted by priority). */
export function Warnings({ rows }: { rows: WarningRow[] | null }) {
  if (!rows || rows.length === 0) return null
  return (
    <ul className="space-y-2">
      {rows.map((w) => (
        <li
          key={w.code}
          className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-sm ${
            w.priority <= 1
              ? 'border-rose-500/30 bg-rose-500/10 text-rose-200'
              : 'border-amber-500/30 bg-amber-500/10 text-amber-200'
          }`}
        >
          <span aria-hidden>⚠</span>
          <span>{w.text}</span>
        </li>
      ))}
    </ul>
  )
}
