// Year: the last 12 months as small calendars for one category, then one line per monthly cycle.
// Tap a day to see what was logged; tap a session to edit it.
import { useMemo, useRef, useState } from 'react'
import { Segmented, Sheet } from '../../../ui/motion'
import { MonthCal } from '../MonthCal'
import { CAT_COLOR, CATEGORIES, MONTHS_SHORT, monthAdd, monthName, weekdayLong, type Category } from '../labels'
import { useCategoryDaysRange, useCycleSummaries, useSessionsOn, useToday, type CycleSummary, type DaySession } from '../queries'
import { LogSheet, type LogTarget } from '../today/LogSheet'
import { SessionRows } from '../today/Recent'
import { ErrorLine, PageHeader, group, prow, sec, t2, tile } from '../ui'

const CAT_OPTIONS = CATEGORIES.map((c) => ({ value: c.id, label: c.id === 'time_feel' ? 'Time' : c.label }))

export default function Year() {
  const t = useToday()
  const today = t.data?.today ?? null
  const first = today ? monthAdd(today, -11) : null
  const days = useCategoryDaysRange(first, today)
  const cycles = useCycleSummaries()
  const [category, setCategory] = useState<Category>('technique')

  const [day, setDay] = useState<string | null>(null)
  const [dayOpen, setDayOpen] = useState(false)
  const [target, setTarget] = useState<LogTarget | null>(null)
  const [logOpen, setLogOpen] = useState(false)
  const dayKey = useRef(0)

  const { hits, played } = useMemo(() => {
    const h: Record<Category, Set<string>> = { technique: new Set(), coordination: new Set(), time_feel: new Set() }
    const any = new Set<string>()
    for (const d of days.data ?? []) {
      if (!d.hit) continue
      h[d.category].add(d.day)
      any.add(d.day)
    }
    return { hits: h, played: any.size }
  }, [days.data])

  if (!today || !first) return <ErrorLine text={t.error} onRetry={t.reload} />
  const months = Array.from({ length: 12 }, (_, i) => monthAdd(first, i))

  return (
    <div>
      <PageHeader kicker={`Last 12 months · ${played} day${played === 1 ? '' : 's'} played`} title="Year" />
      <ErrorLine text={days.error ?? cycles.error} onRetry={() => (days.reload(), cycles.reload())} />
      <Segmented options={CAT_OPTIONS} value={category} onChange={setCategory} />

      <div className={`${tile} mt-3 grid grid-cols-3 gap-x-3.5 gap-y-3 p-4`}>
        {months.map((m) => (
          <div key={m} className="min-w-0">
            <div className={`${t2} mb-1 font-semibold`}>
              {MONTHS_SHORT[Number(m.slice(5, 7)) - 1]}
              {m.slice(5, 7) === '01' ? ` ${m.slice(0, 4)}` : ''}
            </div>
            <MonthCal
              month={m}
              hits={hits[category]}
              color={CAT_COLOR[category]}
              today={today}
              weekStart={t.data!.weekStart}
              cell={9}
              gap={2}
              label={`${monthName(m)} ${m.slice(0, 4)}`}
              onDay={(iso) => {
                dayKey.current++
                setDay(iso)
                setDayOpen(true)
              }}
            />
          </div>
        ))}
      </div>
      <p className={`${t2} mx-1 mt-2`}>Tap a day to see what you played.</p>

      {(cycles.data ?? []).length > 0 && (
        <>
          <div className={sec}>Months</div>
          <div className={group}>
            {(cycles.data ?? []).map((c) => (
              <CycleRow key={c.cycle_id} c={c} />
            ))}
          </div>
        </>
      )}

      <Sheet open={dayOpen} onClose={() => setDayOpen(false)}>
        {day && (
          <DayList
            key={dayKey.current}
            day={day}
            today={today}
            onOpen={(s) => {
              setDayOpen(false)
              setTarget({ mode: 'edit', session: s })
              setLogOpen(true)
            }}
          />
        )}
      </Sheet>
      <LogSheet open={logOpen} target={target} today={today} onClose={() => setLogOpen(false)} onSaved={() => days.reload()} />
    </div>
  )
}

function DayList({ day, today, onOpen }: { day: string; today: string; onOpen: (s: DaySession) => void }) {
  const sessions = useSessionsOn(day)
  return (
    <div className="pb-1">
      <h2 className="m-0 mt-3 px-1 text-[22px] font-bold leading-7 tracking-[-0.012em]">{weekdayLong(day)}</h2>
      <div className="mt-3">
        {sessions.data === null ? (
          <p className={`${t2} mx-1`}>Loading…</p>
        ) : sessions.data.length === 0 ? (
          <p className={`${t2} mx-1`}>Nothing logged this day.</p>
        ) : (
          <div className="[&>div]:bg-[rgba(120,120,128,.16)]">
            <SessionRows rows={sessions.data} today={today} onOpen={onOpen} withDay={false} />
          </div>
        )}
      </div>
      <ErrorLine text={sessions.error} onRetry={sessions.reload} />
    </div>
  )
}

function CycleRow({ c }: { c: CycleSummary }) {
  const parts: string[] = []
  if (c.open) parts.push(`In progress · ${c.in_progress.length + c.done.length} skill${c.in_progress.length + c.done.length === 1 ? '' : 's'}`)
  if (c.done.length) parts.push(`✓ ${c.done.join(', ')}`)
  if (c.extended.length) parts.push(`→ ${c.extended.join(', ')}`)
  if (c.to_backlog.length) parts.push(`↩ ${c.to_backlog.join(', ')}`)
  return (
    <div className={prow}>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] leading-5">
          {monthName(c.label_month)} {c.label_month.slice(0, 4)}
        </span>
        <span className={`block ${t2}`}>{parts.join(' · ') || 'No skills'}</span>
      </span>
    </div>
  )
}
