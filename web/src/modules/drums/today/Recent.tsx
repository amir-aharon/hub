// Recent sessions as a grouped list: category dot, skill, "Today · step 3 · note". Tap to edit.
import { relDay } from '../labels'
import type { DaySession } from '../queries'
import { Chev, Dot, group, prow, t2 } from '../ui'

export function sessionLine(s: DaySession, today: string, withDay = true): string {
  const parts: string[] = []
  if (withDay) parts.push(relDay(s.played_on, today))
  parts.push(s.step ? `step ${s.step.position}` : 'no step')
  if (s.note) parts.push(s.note)
  return parts.join(' · ')
}

export function SessionRows({
  rows,
  today,
  onOpen,
  withDay = true,
}: {
  rows: DaySession[]
  today: string
  onOpen: (s: DaySession) => void
  withDay?: boolean
}) {
  return (
    <div className={group}>
      {rows.map((s) => (
        <button key={s.id} type="button" className={`press ${prow}`} onClick={() => onOpen(s)}>
          {s.skill && <Dot category={s.skill.category} />}
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] leading-5">{s.skill?.name ?? 'Session'}</span>
            <span className={`block truncate ${t2}`}>{sessionLine(s, today, withDay)}</span>
          </span>
          <Chev />
        </button>
      ))}
    </div>
  )
}
