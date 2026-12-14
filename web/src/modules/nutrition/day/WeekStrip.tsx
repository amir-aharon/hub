// "This week": seven mini rings (solid = tagged, dashed = estimate) and the week's balance.
// Tapping a day opens it.
import { num } from '../../../lib/format'
import type { StripDay, WeekStrip as WeekStripData } from '../useDay'
import { GREEN, ORANGE, STATUS_COLOR, T2, weekday, longDate } from './util'

function Mini({ d, budget }: { d: StripDay; budget: number }) {
  const r = 14
  const c = 2 * Math.PI * r
  const f = d.kcalMid ? Math.min(1, d.kcalMid / budget) : 0
  const col = d.status ? STATUS_COLOR[d.status] : 'rgba(235,235,245,.3)'
  return (
    <svg width="36" height="36" viewBox="0 0 36 36" aria-hidden style={{ transform: 'rotate(-90deg)' }}>
      <circle cx="18" cy="18" r={r} fill="none" stroke="rgba(120,120,128,.3)" strokeWidth="5" />
      {d.status && (
        <circle
          cx="18"
          cy="18"
          r={r}
          fill="none"
          stroke={col}
          strokeWidth="5"
          strokeLinecap={d.confirmed ? 'round' : 'butt'}
          strokeDasharray={d.confirmed ? `${c * f} 999` : '3 3.2'}
        />
      )}
    </svg>
  )
}

export function WeekStrip({
  strip,
  selected,
  today,
  firstDay,
  budget,
  outlined,
  onPick,
}: {
  strip: WeekStripData | null
  selected: string
  today: string
  /** Earliest day with data; days before it can't be opened. */
  firstDay: string | null
  /** Scales the mini rings; 2,500 when there is no budget (as in the demo). */
  budget: number | null
  /** A day to outline in green (Task 7: the day the tag tile is on, when it differs). */
  outlined?: string | null
  onPick: (day: string) => void
}) {
  const bal = num(strip?.balance?.balance) ?? 0
  return (
    <div className="rounded-[22px] bg-[#1C1C1E] px-2.5 pb-2 pt-3">
      <div className="flex items-baseline justify-between gap-2 px-1.5 text-[13px] leading-[18px] text-[rgba(235,235,245,.6)]">
        <span className="font-semibold uppercase tracking-[.02em]">This week</span>
        <span>
          Balance{' '}
          <b className="tabular-nums" style={{ color: bal > 0 ? GREEN : bal < 0 ? ORANGE : '#fff' }}>
            {bal > 0 ? `+${bal}` : bal}
          </b>
        </span>
      </div>
      <div className="mt-1.5 grid min-h-[72px] grid-cols-7 gap-0.5">
        {(strip?.days ?? []).map((d) => {
          const isSel = d.day === selected
          const disabled = d.day > today || (firstDay !== null ? d.day < firstDay : d.day !== today)
          return (
            <button
              key={d.day}
              type="button"
              disabled={disabled}
              aria-current={isSel ? 'date' : undefined}
              aria-label={longDate(d.day) + (d.day === today ? ', today' : '')}
              onClick={() => onPick(d.day)}
              className="press flex flex-col items-center gap-1.5 rounded-[14px] py-1.5 disabled:cursor-default disabled:opacity-35"
              style={{
                background: isSel ? 'rgba(120,120,128,.32)' : undefined,
                boxShadow: outlined && outlined === d.day && !isSel ? 'inset 0 0 0 1.5px rgba(48,209,88,.7)' : undefined,
              }}
            >
              <span className="text-xs font-semibold" style={{ color: d.day === today ? GREEN : T2 }}>
                {weekday(d.day)[0]}
              </span>
              <Mini d={d} budget={budget ?? 2500} />
            </button>
          )
        })}
      </div>
    </div>
  )
}
