import { useState } from 'react'
import { Badge, Button, Empty, ErrorNote, Loading } from '../../ui'
import { CATEGORIES, CATEGORY_LABEL, monthShort, type Category, type SkillState } from './labels'
import { Chip } from './parts'
import { SkillEditor } from './SkillEditor'
import { usePool, type PoolSkill } from './queries'

const STATE_FILTERS: { id: SkillState; label: string }[] = [
  { id: 'backlog', label: 'Backlog' },
  { id: 'in_progress', label: 'In progress' },
  { id: 'done', label: 'Done' },
  { id: 'passed_on', label: 'Passed on' },
]

/** The hints shown on a pool card, joined with " · ". */
export function poolHints(s: PoolSkill): string[] {
  const hints: string[] = []
  hints.push(s.step_count === 0 ? 'no steps yet' : `${s.step_count} step${s.step_count === 1 ? '' : 's'}`)
  if (s.last_step_position !== null && s.state !== 'done') hints.push(`last at step ${s.last_step_position}`)
  if (s.explored_count > 0) hints.push(`tried ${s.explored_count}× while exploring`)
  if (s.unblocks.length > 0) hints.push(`unblocks ${s.unblocks.join(', ')}`)
  if (s.left_cycle_month && s.state === 'backlog') hints.push(`back from ${monthShort(s.left_cycle_month)}`)
  return hints
}

export default function Skills() {
  const pool = usePool()
  const [state, setState] = useState<SkillState>('backlog')
  const [category, setCategory] = useState<Category | 'all'>('all')
  const [editing, setEditing] = useState<number | 'new' | null>(null)

  const rows = (pool.data ?? []).filter((s) => s.state === state && (category === 'all' || s.category === category))

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-zinc-50">Skills</h1>
        <Button variant="primary" size="sm" onClick={() => setEditing('new')}>+ Add skill</Button>
      </header>

      <div className="space-y-2">
        <div className="flex flex-wrap gap-1.5">
          {STATE_FILTERS.map((f) => (
            <Chip key={f.id} on={state === f.id} onClick={() => setState(f.id)}>{f.label}</Chip>
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Chip on={category === 'all'} onClick={() => setCategory('all')}>All</Chip>
          {CATEGORIES.map((c) => (
            <Chip key={c.id} on={category === c.id} onClick={() => setCategory(c.id)}>{c.short}</Chip>
          ))}
        </div>
      </div>

      <ErrorNote error={pool.error} />
      {pool.loading && !pool.data && <Loading />}
      {pool.data && rows.length === 0 && (
        <Empty>{state === 'backlog' ? 'The backlog is empty. Add skills you want to work on.' : 'Nothing here.'}</Empty>
      )}

      <div className="space-y-2">
        {rows.map((s) => (
          <button
            key={s.skill_id}
            type="button"
            onClick={() => setEditing(s.skill_id)}
            className="block w-full rounded-2xl border border-zinc-800 bg-zinc-900/70 p-3 text-left hover:border-zinc-700"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-zinc-100">{s.state === 'done' ? '✓ ' : ''}{s.name}</span>
              <Badge tone="muted">{CATEGORY_LABEL[s.category]}</Badge>
            </div>
            <div className="mt-1 text-xs text-zinc-500">{poolHints(s).join(' · ')}</div>
          </button>
        ))}
      </div>

      {editing !== null && (
        <SkillEditor
          skillId={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={pool.reload}
        />
      )}
    </div>
  )
}
