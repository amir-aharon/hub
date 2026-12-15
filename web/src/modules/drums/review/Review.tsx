// Monthly review: step 1 settles each open skill (Done · Extend · Backlog), step 2 picks next month's skills.
// First use (no cycle yet) is step 2 alone. Before the due date it only says when the review opens.
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Segmented, SwipeRow, useToast } from '../../../ui/motion'
import { CAT_COLOR, CATEGORIES, CATEGORY_LABEL, monthName, nextMonth, poolHints, shortDate, type Outcome } from '../labels'
import { friendly, setSkillState, startCycle, useActiveSkills, useOpenCycle, usePool, type ActiveSkill } from '../queries'
import { currentStep } from '../today/SkillCard'
import { Check, Dot, ErrorLine, PageHeader, link, primary, sec, t2, tile } from '../ui'

const OUTCOMES = [
  { value: 'done', label: 'Done' },
  { value: 'extended', label: 'Extend' },
  { value: 'backlog', label: 'Backlog' },
]

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

export default function Review() {
  const cycle = useOpenCycle()
  const active = useActiveSkills()
  const pool = usePool()
  const navigate = useNavigate()
  const toast = useToast()
  const [step, setStep] = useState<1 | 2>(1)
  const [outcomes, setOutcomes] = useState<Record<number, Outcome>>({})
  const [picks, setPicks] = useState<number[]>([])
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const loadError = cycle.error ?? active.error ?? pool.error
  const reload = () => {
    cycle.reload()
    active.reload()
    pool.reload()
  }
  const toToday = (
    <Link to="/drums" className={`${link} mb-1 inline-block`}>
      ‹ Today
    </Link>
  )

  if (!cycle.data && cycle.loading) return null
  if (loadError && !cycle.data && !active.data) {
    return (
      <div>
        <PageHeader back={toToday} kicker="Monthly review" title="Review" />
        <ErrorLine text={loadError} onRetry={reload} />
      </div>
    )
  }

  const c = cycle.data
  if (c && !c.due) {
    return (
      <div>
        <PageHeader back={toToday} kicker="Monthly review" title={monthName(c.label_month)} />
        <div className={`${tile} p-4`}>
          <p className="m-0 text-[15px] leading-5">
            The {monthName(c.label_month)} review opens on {shortDate(c.due_on)}.
          </p>
        </div>
      </div>
    )
  }

  const skills = active.data ?? []
  const open = skills.filter((s) => s.state === 'in_progress')
  const done = skills.filter((s) => s.state === 'done')
  const firstUse = !c
  const shown = firstUse ? 2 : step
  const allChosen = open.every((s) => outcomes[s.skill_id])

  const extended = open.filter((s) => outcomes[s.skill_id] === 'extended')
  const backlog = (pool.data ?? []).filter((s) => s.state === 'backlog')
  const picked = backlog.filter((s) => picks.includes(s.skill_id))
  const chosenCats = [...extended.map((s) => s.category), ...picked.map((s) => s.category)]
  const total = extended.length + picked.length
  const missing = CATEGORIES.filter((cat) => !chosenCats.includes(cat.id))
  const reasons = [
    ...(missing.length ? [`Missing ${missing.map((m) => m.label).join(', ')}`] : []),
    ...(total > 4 ? ['At most 4'] : total < 3 ? ['At least 3'] : []),
  ]
  const newLabel = c ? monthName(nextMonth(c.label_month)) : null

  async function start() {
    setSaving(true)
    setError(null)
    try {
      await startCycle(outcomes, picks)
      toast.show(newLabel ? `${newLabel} started` : 'Started')
      navigate('/drums')
    } catch (e) {
      setError(friendly(e))
      setSaving(false)
    }
  }

  async function passOn(id: number, name: string) {
    setPicks((p) => p.filter((x) => x !== id))
    try {
      await setSkillState(id, 'passed_on')
      pool.reload()
      toast.show(`Passed on ${name}`, async () => {
        try {
          await setSkillState(id, 'backlog')
        } catch (e) {
          setError(friendly(e))
        }
        pool.reload()
      })
    } catch (e) {
      setError(friendly(e))
      pool.reload()
    }
  }

  if (shown === 1 && c) {
    return (
      <div>
        <PageHeader back={toToday} kicker="Monthly review · 1 of 2" title={monthName(c.label_month)} />
        <div className="flex flex-col gap-2.5">
          {open.map((s) => (
            <OutcomeTile
              key={s.skill_id}
              skill={s}
              value={outcomes[s.skill_id]}
              onChange={(o) => setOutcomes((prev) => ({ ...prev, [s.skill_id]: o }))}
            />
          ))}
          {done.map((s) => (
            <div key={s.skill_id} className={`${tile} p-4 opacity-60`}>
              <div className="text-[15px] font-semibold leading-5">✓ {s.name}</div>
              <div className={t2}>
                done{s.done_on ? ` ${shortDate(s.done_on)}` : ''}
                {s.explored.length > 0 && ` · explored: ${[...new Set(s.explored.map((e) => e.skill_name))].join(', ')}`}
              </div>
            </div>
          ))}
        </div>
        <ErrorLine text={loadError} onRetry={reload} />
        <button type="button" className={`${primary} mt-5`} disabled={!allChosen} onClick={() => setStep(2)}>
          Next
        </button>
      </div>
    )
  }

  return (
    <div>
      <PageHeader
        back={
          firstUse ? (
            toToday
          ) : (
            <button type="button" className={`${link} mb-1 inline-block`} onClick={() => setStep(1)}>
              ‹ Back
            </button>
          )
        }
        kicker={firstUse ? 'First month' : 'Monthly review · 2 of 2'}
        title={firstUse ? 'Pick your first skills' : newLabel}
      />
      <p className={`${t2} mx-1`}>
        3–4 skills, at least one per category.
        {extended.length > 0 && ` Continuing: ${extended.map((s) => s.name).join(', ')}.`}
      </p>

      {CATEGORIES.map((cat) => {
        const have = chosenCats.filter((x) => x === cat.id).length
        const options = backlog.filter((s) => s.category === cat.id)
        return (
          <section key={cat.id}>
            <div className={sec}>
              <span style={{ color: CAT_COLOR[cat.id] }}>{cat.label}</span>
              <span className="normal-case tracking-normal">{have === 0 ? 'needs one' : 'optional'}</span>
            </div>
            {options.length === 0 ? (
              <p className={`${t2} mx-1`}>No backlog skills here. Add some in Skills.</p>
            ) : (
              <div className="overflow-hidden rounded-[22px] bg-[#1C1C1E]">
                {options.map((s, i) => {
                  const on = picks.includes(s.skill_id)
                  const stepless = s.step_count === 0
                  const toggle = () => {
                    if (stepless) return
                    setPicks((p) => (on ? p.filter((x) => x !== s.skill_id) : [...p, s.skill_id]))
                  }
                  return (
                    <SwipeRow key={s.skill_id} label="Pass on" neutral onDelete={() => passOn(s.skill_id, s.name)} onTap={toggle}>
                      {i > 0 && <div className="mx-4 border-t border-[rgba(84,84,88,.6)]" />}
                      <div
                        role="button"
                        aria-pressed={on}
                        aria-disabled={stepless}
                        className={`flex min-h-11 items-center gap-2.5 px-4 py-2 ${stepless ? 'opacity-40' : ''}`}
                      >
                        <Dot category={s.category} />
                        <span className="min-w-0 flex-1">
                          <span className="block text-[15px] leading-5">{s.name}</span>
                          <span className={`block truncate ${t2}`}>
                            {stepless ? 'add steps first' : poolHints(s).join(' · ') || CATEGORY_LABEL[s.category]}
                          </span>
                        </span>
                        <Check on={on} />
                      </div>
                    </SwipeRow>
                  )
                })}
              </div>
            )}
          </section>
        )
      })}

      <ErrorLine text={error ?? loadError} onRetry={error ? undefined : reload} />
      <button type="button" className={`${primary} mt-6`} disabled={reasons.length > 0 || saving} onClick={start}>
        {saving ? 'Starting…' : firstUse ? 'Start' : `Start ${newLabel} · ${plural(total, 'skill')}`}
      </button>
      {reasons.length > 0 && <p className={`${t2} mx-1 mt-2 text-center`}>{reasons.join(' · ')}</p>}
    </div>
  )
}

function OutcomeTile({ skill: s, value, onChange }: { skill: ActiveSkill; value?: Outcome; onChange: (o: Outcome) => void }) {
  const at = currentStep(s)
  return (
    <div className={`${tile} p-4`}>
      <div className="text-[13px] font-semibold uppercase leading-[18px] tracking-[.02em]" style={{ color: CAT_COLOR[s.category] }}>
        {CATEGORY_LABEL[s.category]}
      </div>
      <div className="mt-0.5 text-[15px] font-semibold leading-5">{s.name}</div>
      <div className={t2}>
        {plural(s.cycle_sessions, 'session')}
        {at > 0 ? ` · reached step ${at} of ${s.step_count}` : ' · not started'}
      </div>
      <div className="mt-3">
        <Segmented options={OUTCOMES} value={value ?? ''} onChange={(o) => onChange(o as Outcome)} />
      </div>
    </div>
  )
}
