import { CATEGORIES } from './labels'
import type { CategoryDay } from './queries'

/** One hit/miss row per category, oldest day on the left. */
export function HitRows({ days, count }: { days: CategoryDay[] | null; count: number }) {
  return (
    <div className="space-y-1.5">
      {CATEGORIES.map((c) => {
        const row = (days ?? []).filter((d) => d.category === c.id).slice(-count)
        const cells = row.length ? row : Array.from({ length: count }, () => null)
        return (
          <div key={c.id} className="flex items-center gap-2">
            <span className="w-11 shrink-0 text-xs text-zinc-500">{c.short}</span>
            <div className="flex flex-1 gap-[3px]">
              {cells.map((d, i) => (
                <div
                  key={d?.day ?? i}
                  title={d ? `${d.day}${d.hit ? ' · played' : ''}` : undefined}
                  className={`aspect-square flex-1 rounded-[3px] ${d?.hit ? 'bg-emerald-500' : 'bg-zinc-800'}`}
                />
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}
