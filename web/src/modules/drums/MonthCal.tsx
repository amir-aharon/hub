// A small month calendar: one square per day, filled in a category colour on played days.
import { daysInMonth, weekday } from './labels'

const PAST = '#2c2c2e'
const FUTURE = '#131315'

/**
 * `month` is the first of the month (YYYY-MM-01). Columns are weekdays starting at `weekStart`
 * (0 = Sunday). Today gets a white outline. Always reserves 6 rows when `fixedRows`, so cards keep one height.
 */
export function MonthCal({
  month,
  hits,
  color,
  today,
  weekStart,
  cell = 11,
  gap = 3,
  fixedRows = false,
  onDay,
  label,
}: {
  month: string
  hits: Set<string>
  color: string
  today: string
  weekStart: number
  cell?: number
  gap?: number
  fixedRows?: boolean
  onDay?: (iso: string) => void
  label?: string
}) {
  const n = daysInMonth(month)
  const pad = (weekday(month) - weekStart + 7) % 7
  const rows = fixedRows ? 6 : Math.ceil((pad + n) / 7)
  const w = 7 * cell + 6 * gap
  const h = rows * cell + (rows - 1) * gap
  const prefix = month.slice(0, 8)
  const r = Math.round(cell * 0.32 * 10) / 10
  return (
    <svg width={w + 2} height={h + 2} viewBox={`-1 -1 ${w + 2} ${h + 2}`} className="block shrink-0" role="img" aria-label={label}>
      {Array.from({ length: n }, (_, i) => {
        const day = i + 1
        const iso = `${prefix}${String(day).padStart(2, '0')}`
        const k = pad + i
        const on = hits.has(iso)
        const fill = on ? color : iso <= today ? PAST : FUTURE
        const isToday = iso === today
        return (
          <rect
            key={iso}
            x={(k % 7) * (cell + gap)}
            y={Math.floor(k / 7) * (cell + gap)}
            width={cell}
            height={cell}
            rx={r}
            fill={fill}
            stroke={isToday ? '#fff' : undefined}
            strokeWidth={isToday ? 1.5 : undefined}
            onClick={onDay && iso <= today ? () => onDay(iso) : undefined}
            style={onDay && iso <= today ? { cursor: 'pointer' } : undefined}
          >
            <title>{`${iso}${on ? ' · played' : ''}`}</title>
          </rect>
        )
      })}
    </svg>
  )
}
