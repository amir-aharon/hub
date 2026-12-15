// Skills: what's in progress on top, then the pool by state (Backlog · Done · Passed on). Tap to edit.
import { useRef, useState } from 'react'
import { Segmented } from '../../../ui/motion'
import { poolHints, shortDate, type SkillState } from '../labels'
import { useActiveSkills, usePool, type PoolSkill } from '../queries'
import { cardLine } from '../today/SkillCard'
import { Chev, Dot, ErrorLine, PageHeader, PlusButton, group, prow, sec, t2 } from '../ui'
import { SkillEditor } from './SkillEditor'

type Filter = Exclude<SkillState, 'in_progress'>
const FILTERS = [
  { value: 'backlog', label: 'Backlog' },
  { value: 'done', label: 'Done' },
  { value: 'passed_on', label: 'Passed on' },
] as const

const EMPTY: Record<Filter, string> = {
  backlog: 'Add skills you want to work on later.',
  done: 'Nothing done yet.',
  passed_on: 'Nothing passed on.',
}

export default function Skills() {
  const pool = usePool()
  const active = useActiveSkills()
  const [filter, setFilter] = useState<Filter>('backlog')
  const [editing, setEditing] = useState<number | 'new' | null>(null)
  const [open, setOpen] = useState(false)
  const last = useRef<number | 'new' | null>(null)
  if (editing !== null) last.current = editing

  const reload = () => {
    pool.reload()
    active.reload()
  }
  const edit = (id: number | 'new') => {
    setEditing(id)
    setOpen(true)
  }

  const inCycle = new Set((active.data ?? []).map((a) => a.skill_id))
  const rows = (pool.data ?? []).filter((s) => s.state === filter && !inCycle.has(s.skill_id))
  const waiting = (pool.data ?? []).filter((s) => s.state === 'backlog').length

  return (
    <div>
      <PageHeader
        kicker={`${(active.data ?? []).length} in progress · ${waiting} waiting`}
        title="Skills"
        action={<PlusButton label="Add skill" onClick={() => edit('new')} />}
      />
      <ErrorLine text={pool.error ?? active.error} onRetry={reload} />

      {(active.data ?? []).length > 0 && (
        <>
          <div className={sec}>In progress</div>
          <div className={group}>
            {(active.data ?? []).map((s) => (
              <button key={s.skill_id} type="button" className={`press ${prow}`} onClick={() => edit(s.skill_id)}>
                <Dot category={s.category} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] leading-5">{s.name}</span>
                  <span className={`block truncate ${t2}`}>
                    {s.state === 'done' ? cardLine(s) : `${cardLine(s).split(' · ')[0]} · month ${s.month_n}`}
                  </span>
                </span>
                <Chev />
              </button>
            ))}
          </div>
        </>
      )}

      <div className="mt-5">
        <Segmented options={FILTERS} value={filter} onChange={setFilter} />
      </div>
      <div className="mt-2.5">
        {pool.data && rows.length === 0 ? (
          <p className={`${t2} mx-1 py-2`}>{EMPTY[filter]}</p>
        ) : (
          <div className={group}>
            {rows.map((s) => (
              <PoolRow key={s.skill_id} skill={s} onTap={() => edit(s.skill_id)} />
            ))}
          </div>
        )}
      </div>

      <SkillEditor
        open={open}
        skillId={last.current === 'new' ? null : last.current}
        onClose={() => {
          setOpen(false)
          setEditing(null)
        }}
        onSaved={reload}
      />
    </div>
  )
}

function PoolRow({ skill: s, onTap }: { skill: PoolSkill; onTap: () => void }) {
  const hints = s.state === 'done' && s.done_on ? [`done ${shortDate(s.done_on)}`, ...poolHints(s)] : poolHints(s)
  return (
    <button type="button" className={`press ${prow}`} onClick={onTap}>
      <Dot category={s.category} hollow={s.state !== 'done'} />
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] leading-5">{s.name}</span>
        <span className={`block truncate ${t2}`}>{hints.join(' · ')}</span>
      </span>
      <Chev />
    </button>
  )
}
