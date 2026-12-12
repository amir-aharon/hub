import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge, Button, Card, ErrorNote, Loading } from '../../ui'
import { HitRows } from './HitRows'
import { LogSheet, type LogSheetProps } from './LogSheet'
import { CATEGORIES, dayRange, monthName, shortDate, type Category } from './labels'
import { SectionTitle } from './parts'
import {
  friendly, markDone, undoDone, useActiveSkills, useCategoryDays, useOpenCycle, type ActiveSkill,
} from './queries'

type SheetState =
  | { mode: 'active'; skill: { skill_id: number; name: string } }
  | { mode: 'exploring'; category: Category }
  | null

export default function Home() {
  const cycle = useOpenCycle()
  const skills = useActiveSkills()
  const days = useCategoryDays(21)
  const [sheet, setSheet] = useState<SheetState>(null)
  const [error, setError] = useState<string | null>(null)

  const reload = () => {
    skills.reload()
    days.reload()
    cycle.reload()
  }

  async function toggleDone(s: ActiveSkill) {
    const undo = s.state === 'done'
    if (!window.confirm(undo ? `Undo done for "${s.name}"?` : `Mark "${s.name}" done?`)) return
    setError(null)
    try {
      await (undo ? undoDone(s.skill_id) : markDone(s.skill_id))
      reload()
    } catch (e) {
      setError(friendly(e))
    }
  }

  if (cycle.loading && !cycle.data && skills.loading) return <Loading />
  const c = cycle.data

  return (
    <div className="space-y-4">
      <header className="flex items-baseline justify-between">
        <h1 className="text-xl font-semibold text-zinc-50">Drums{c ? ` · ${monthName(c.label_month)}` : ''}</h1>
      </header>

      {c?.due && (
        <Link to="/drums/review" className="block rounded-2xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
          Review weekend {dayRange(c.weekend_start, c.weekend_end)} · <span className="font-semibold">Start review →</span>
        </Link>
      )}

      <ErrorNote error={cycle.error ?? skills.error ?? days.error ?? error} />

      <Card>
        <HitRows days={days.data} count={21} />
      </Card>

      {!cycle.loading && !c && (
        <Card>
          <p className="mb-3 text-sm text-zinc-400">
            No skills in progress yet. Fill the pool in Skills, then pick 3–4 skills, at least one per category.
          </p>
          <Link to="/drums/review"><Button variant="primary" className="w-full">Pick your first skills</Button></Link>
        </Card>
      )}

      {c && CATEGORIES.map((cat) => (
        <CategoryBlock
          key={cat.id}
          category={cat.id}
          label={cat.label}
          skills={(skills.data ?? []).filter((s) => s.category === cat.id)}
          onLog={(s) => setSheet({ mode: 'active', skill: s })}
          onExplore={() => setSheet({ mode: 'exploring', category: cat.id })}
          onToggleDone={toggleDone}
        />
      ))}

      {sheet && <LogSheet {...(sheet as LogSheetProps)} onClose={() => setSheet(null)} onSaved={reload} />}
    </div>
  )
}

function CategoryBlock({ category, label, skills, onLog, onExplore, onToggleDone }: {
  category: Category
  label: string
  skills: ActiveSkill[]
  onLog: (s: ActiveSkill) => void
  onExplore: () => void
  onToggleDone: (s: ActiveSkill) => void
}) {
  const exploring = skills.length > 0 && skills.every((s) => s.category_exploring)
  return (
    <section data-category={category}>
      <SectionTitle aside={exploring ? 'exploring until the review' : undefined}>{label}</SectionTitle>
      <div className="space-y-2">
        {skills.length === 0 && <p className="text-sm text-zinc-500">Nothing in progress.</p>}
        {skills.map((s) => (
          <SkillCard
            key={s.skill_id}
            skill={s}
            onLog={s.state === 'done' ? (exploring ? onExplore : undefined) : () => onLog(s)}
            onToggleDone={() => onToggleDone(s)}
          />
        ))}
      </div>
    </section>
  )
}

function SkillCard({ skill: s, onLog, onToggleDone }: {
  skill: ActiveSkill
  onLog?: () => void
  onToggleDone: () => void
}) {
  const done = s.state === 'done'
  return (
    <div className={`rounded-2xl border bg-zinc-900/70 p-3 ${done && s.category_exploring ? 'border-dashed border-emerald-500/50' : 'border-zinc-800'}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-zinc-100">{done ? '✓ ' : ''}{s.name}</span>
            {done && s.category_exploring && <Badge tone="ok">exploring</Badge>}
          </div>
          <div className="mt-0.5 text-xs text-zinc-500">
            month {s.month_n} · {s.step_count} step{s.step_count === 1 ? '' : 's'}
            {done && s.done_on ? ` · done ${shortDate(s.done_on)}` : ''}
          </div>
        </div>
        {onLog && <Button variant="primary" size="sm" onClick={onLog}>Log</Button>}
      </div>

      {done && s.category_exploring ? (
        s.explored.length > 0 ? (
          <ul className="mt-2 space-y-0.5 text-xs text-zinc-400">
            {s.explored.map((e) => (
              <li key={e.id}>{shortDate(e.played_on)} · {e.skill_name} · {e.minutes} min</li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-xs text-zinc-500">Try anything in this category until the review.</p>
        )
      ) : (
        <ul className="mt-2 space-y-0.5 text-xs text-zinc-400">
          {s.recent.length === 0 && <li className="text-zinc-500">No sessions yet.</li>}
          {s.recent.map((r) => (
            <li key={r.id} className="truncate">
              {shortDate(r.played_on)} · {r.position !== null ? `step ${r.position}` : 'no step'} · {r.minutes} min
              {r.note ? <span className="text-zinc-500"> · {r.note}</span> : null}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-2 text-right">
        <button type="button" onClick={onToggleDone} className="text-xs text-zinc-500 underline-offset-2 hover:underline">
          {done ? 'Undo done' : 'Mark done'}
        </button>
      </div>
    </div>
  )
}
