import { useEffect, useMemo, useState } from 'react'
import { Card, Empty, ErrorNote, Loading } from '../../ui'
import { dayIndex } from '../../lib/format'
import { LogSheet } from './LogSheet'
import { CATEGORY_LABEL, monthName, shortDate } from './labels'
import { SectionTitle } from './parts'
import {
  fetchWeekStartsOn, usePracticeDays, useCycleSummaries, useSessionsOn, type CycleSummary, type DaySession,
} from './queries'

export default function Year() {
  const days = usePracticeDays()
  const cycles = useCycleSummaries()
  const [weekStart, setWeekStart] = useState(1)
  const [selected, setSelected] = useState<string | null>(null)
  const [editing, setEditing] = useState<DaySession | null>(null)
  const sessions = useSessionsOn(selected)

  useEffect(() => {
    fetchWeekStartsOn().then(setWeekStart).catch(() => {})
  }, [])

  // One cell per day, padded at the start so columns are weeks.
  const cells = useMemo(() => {
    const list = days.data ?? []
    if (list.length === 0) return []
    // dayIndex counts days since 1970-01-01, a Thursday (weekday 4).
    const dow = (((dayIndex(list[0].day) + 4) % 7) + 7) % 7
    const pad = (dow - weekStart + 7) % 7
    return [...Array.from({ length: pad }, () => null), ...list]
  }, [days.data, weekStart])

  const playedDays = cells.filter((c) => c?.hit).length
  const columns = Math.ceil(cells.length / 7)

  return (
    <div className="space-y-4">
      <header className="flex items-baseline justify-between">
        <h1 className="text-xl font-semibold text-zinc-50">Year</h1>
        {days.data && <span className="text-sm text-zinc-500">{playedDays} days played</span>}
      </header>

      <ErrorNote error={days.error ?? cycles.error} />

      <Card>
        {days.loading && !days.data ? <Loading /> : cells.length === 0 ? (
          <Empty>No practice days yet.</Empty>
        ) : (
          <div
            className="grid gap-[2px]"
            style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, gridTemplateRows: 'repeat(7, auto)', gridAutoFlow: 'column' }}
          >
            {cells.map((c, i) =>
              c === null ? <div key={`pad${i}`} /> : (
                <button
                  key={c.day}
                  type="button"
                  aria-label={`${c.day}${c.hit ? ', played' : ''}`}
                  onClick={() => setSelected(c.day === selected ? null : c.day)}
                  className={`aspect-square rounded-[2px] ${c.hit ? 'bg-emerald-500' : 'bg-zinc-800'} ${
                    c.day === selected ? 'ring-2 ring-zinc-100' : ''
                  }`}
                />
              ),
            )}
          </div>
        )}
        <p className="mt-2 text-xs text-zinc-500">Tap a day to see its sessions.</p>
      </Card>

      {selected && (
        <Card title={shortDate(selected)}>
          {sessions.loading && !sessions.data ? <Loading /> : (sessions.data ?? []).length === 0 ? (
            <Empty>No sessions.</Empty>
          ) : (
            <ul className="divide-y divide-zinc-800">
              {(sessions.data ?? []).map((s) => (
                <li key={s.id}>
                  <button type="button" onClick={() => setEditing(s)} className="flex w-full items-baseline justify-between gap-2 py-2 text-left">
                    <span className="min-w-0">
                      <span className="text-zinc-100">{s.skill?.name}</span>
                      <span className="text-xs text-zinc-500">
                        {' '}· {s.skill ? CATEGORY_LABEL[s.skill.category] : ''}
                        {s.step ? ` · step ${s.step.position}: ${s.step.title}` : ''}
                      </span>
                      {s.note && <span className="block truncate text-xs text-zinc-500">{s.note}</span>}
                    </span>
                    <span className="shrink-0 text-sm tabular-nums text-zinc-400">{s.minutes} min</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      <section>
        <SectionTitle>Months</SectionTitle>
        {cycles.data && cycles.data.length === 0 && <Empty>No months yet.</Empty>}
        <div className="space-y-2">
          {(cycles.data ?? []).map((c) => <CycleLine key={c.cycle_id} cycle={c} />)}
        </div>
      </section>

      {editing && (
        <LogSheet
          mode="edit"
          session={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            sessions.reload()
            days.reload()
          }}
        />
      )}
    </div>
  )
}

function CycleLine({ cycle: c }: { cycle: CycleSummary }) {
  const parts: string[] = []
  if (c.done.length) parts.push(`✓ ${c.done.join(', ')}`)
  if (c.extended.length) parts.push(`→ ${c.extended.join(', ')}`)
  if (c.to_backlog.length) parts.push(`↩ ${c.to_backlog.join(', ')}`)
  if (c.open && c.in_progress.length) parts.push(`in progress: ${c.in_progress.join(', ')}`)
  const year = c.label_month.slice(0, 4)
  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-3">
      <div className="font-semibold text-zinc-100">
        {monthName(c.label_month)} {year}{c.open ? <span className="font-normal text-zinc-500"> · in progress</span> : null}
      </div>
      <div className="mt-0.5 text-xs text-zinc-400">{parts.join(' · ') || 'no skills'}</div>
    </div>
  )
}
