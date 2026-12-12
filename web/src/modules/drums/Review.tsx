import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button, Card, Empty, ErrorNote, Loading } from '../../ui'
import { CATEGORIES, CATEGORY_LABEL, OUTCOME_LABEL, monthName, nextMonth, shortDate, type Outcome } from './labels'
import { Chip, SectionTitle } from './parts'
import { poolHints } from './Skills'
import {
  friendly, setSkillState, startCycle, useActiveSkills, useOpenCycle, usePool, type ActiveSkill,
} from './queries'

const OUTCOMES: Outcome[] = ['done', 'extended', 'backlog']

export default function Review() {
  const cycle = useOpenCycle()
  const active = useActiveSkills()
  const pool = usePool()
  const navigate = useNavigate()
  const [step, setStep] = useState<1 | 2>(1)
  const [outcomes, setOutcomes] = useState<Record<number, Outcome>>({})
  const [picks, setPicks] = useState<number[]>([])
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  if ((cycle.loading && !cycle.data) || (active.loading && !active.data)) return <Loading />
  const c = cycle.data
  const skills = active.data ?? []
  const open = skills.filter((s) => s.state === 'in_progress')
  const done = skills.filter((s) => s.state === 'done')

  if (c && !c.due) {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-semibold text-zinc-50">Monthly review</h1>
        <Card>
          <p className="text-sm text-zinc-400">The {monthName(c.label_month)} review opens on {shortDate(c.due_on)}.</p>
          <Link to="/drums" className="mt-3 inline-block text-sm text-emerald-400">← Back to Home</Link>
        </Card>
      </div>
    )
  }

  const firstUse = !c
  const effectiveStep = firstUse ? 2 : step
  const allChosen = open.every((s) => outcomes[s.skill_id])
  const extended = open.filter((s) => outcomes[s.skill_id] === 'extended')
  const backlog = (pool.data ?? []).filter((s) => s.state === 'backlog')
  const picked = backlog.filter((s) => picks.includes(s.skill_id))
  const chosenCategories = [...extended.map((s) => s.category), ...picked.map((s) => s.category)]
  const total = extended.length + picked.length
  const missing = CATEGORIES.filter((cat) => !chosenCategories.includes(cat.id))
  const canStart = total >= 3 && total <= 4 && missing.length === 0 && !saving
  const newLabel = c ? monthName(nextMonth(c.label_month)) : null

  async function start() {
    setSaving(true)
    setError(null)
    try {
      await startCycle(outcomes, picks)
      navigate('/drums')
    } catch (e) {
      setError(friendly(e))
      setSaving(false)
    }
  }

  async function passOn(id: number, name: string) {
    if (!window.confirm(`Pass on "${name}"? It stays in the pool, hidden from the backlog.`)) return
    try {
      await setSkillState(id, 'passed_on')
      setPicks(picks.filter((x) => x !== id))
      pool.reload()
    } catch (e) {
      setError(friendly(e))
    }
  }

  return (
    <div className="space-y-4">
      <div className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
        {firstUse ? 'First month' : `Step ${effectiveStep} of 2`}
      </div>

      {effectiveStep === 1 && c && (
        <>
          <h1 className="text-xl font-semibold text-zinc-50">{monthName(c.label_month)}: what happened?</h1>
          {open.map((s) => (
            <OutcomeCard key={s.skill_id} skill={s} value={outcomes[s.skill_id]}
              onChange={(o) => setOutcomes({ ...outcomes, [s.skill_id]: o })} />
          ))}
          {done.map((s) => (
            <div key={s.skill_id} className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-3">
              <div className="font-semibold text-zinc-300">✓ {s.name}</div>
              <div className="mt-0.5 text-xs text-zinc-500">
                done {s.done_on ? shortDate(s.done_on) : ''}
                {s.explored.length > 0 ? ` · explored: ${[...new Set(s.explored.map((e) => e.skill_name))].join(', ')}` : ''}
              </div>
            </div>
          ))}
          <Button variant="primary" className="w-full" disabled={!allChosen} onClick={() => setStep(2)}>
            Next: pick skills →
          </Button>
        </>
      )}

      {effectiveStep === 2 && (
        <>
          <h1 className="text-xl font-semibold text-zinc-50">
            {firstUse ? 'Pick your first skills' : `${newLabel}: pick skills`}
          </h1>
          <p className="text-sm text-zinc-400">3–4 skills, at least one per category.</p>
          {extended.length > 0 && (
            <p className="text-sm text-zinc-300">Continuing: {extended.map((s) => s.name).join(', ')}</p>
          )}

          {CATEGORIES.map((cat) => {
            const have = chosenCategories.filter((x) => x === cat.id).length
            const options = backlog.filter((s) => s.category === cat.id)
            return (
              <section key={cat.id}>
                <SectionTitle aside={have === 0 ? 'needs one' : `optional (have ${have})`}>{cat.label}</SectionTitle>
                {options.length === 0 && <Empty>No backlog skills here. Add some in Skills.</Empty>}
                <div className="space-y-2">
                  {options.map((s) => {
                    const on = picks.includes(s.skill_id)
                    const disabled = s.step_count === 0
                    return (
                      <div key={s.skill_id}
                        className={`rounded-2xl border p-3 ${on ? 'border-emerald-500 bg-emerald-500/10' : 'border-zinc-800 bg-zinc-900/70'} ${disabled ? 'opacity-50' : ''}`}>
                        <div className="flex items-start justify-between gap-2">
                          <button type="button" disabled={disabled} className="min-w-0 flex-1 text-left"
                            onClick={() => setPicks(on ? picks.filter((x) => x !== s.skill_id) : [...picks, s.skill_id])}>
                            <div className="font-semibold text-zinc-100">{on ? '✓ ' : ''}{s.name}</div>
                            <div className="mt-0.5 text-xs text-zinc-500">
                              {disabled ? 'add steps first' : poolHints(s).join(' · ')}
                            </div>
                          </button>
                          <button type="button" onClick={() => passOn(s.skill_id, s.name)} className="shrink-0 text-xs text-zinc-500 hover:text-zinc-300">
                            Pass on
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </section>
            )
          })}

          <div className="text-sm">
            <span className="text-zinc-300">{total} active</span>
            {missing.length === 0
              ? <span className="text-emerald-400"> · all categories covered</span>
              : <span className="text-amber-300"> · missing {missing.map((m) => CATEGORY_LABEL[m.id]).join(', ')}</span>}
            {total > 4 && <span className="text-amber-300"> · at most 4</span>}
          </div>

          <ErrorNote error={error ?? pool.error} />

          <div className="flex gap-2">
            {!firstUse && <Button variant="secondary" onClick={() => setStep(1)}>← Back</Button>}
            <Button variant="primary" className="flex-1" disabled={!canStart} onClick={start}>
              {saving ? 'Starting…' : firstUse ? 'Start' : `Start ${newLabel}`}
            </Button>
          </div>
        </>
      )}
    </div>
  )
}

function OutcomeCard({ skill: s, value, onChange }: { skill: ActiveSkill; value?: Outcome; onChange: (o: Outcome) => void }) {
  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-zinc-100">{s.name}</span>
        <span className="text-xs text-zinc-500">{CATEGORY_LABEL[s.category]}</span>
      </div>
      <div className="mt-0.5 text-xs text-zinc-500">
        month {s.month_n} · {s.cycle_sessions} session{s.cycle_sessions === 1 ? '' : 's'}
        {s.recent.length > 0 && ` · steps: ${s.recent.map((r) => r.position ?? '–').join(' · ')}`}
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {OUTCOMES.map((o) => (
          <Chip key={o} on={value === o} onClick={() => onChange(o)}>{OUTCOME_LABEL[o]}</Chip>
        ))}
      </div>
    </div>
  )
}
