// The log sheet: log a session, explore a finished category, or edit / delete a past session.
// Step: a short ladder (previous · current · next); "All N" turns the sheet into the full list.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type React from 'react'
import { Segmented, Sheet, useToast } from '../../../ui/motion'
import { addDays } from '../../../lib/format'
import { CATEGORY_LABEL, type Category } from '../labels'
import {
  addSkill, deleteSession, fetchSteps, friendly, logSession, restoreSession, updateSession, usePool,
  type ActiveSkill, type DaySession, type SessionInput, type Step,
} from '../queries'
import { currentStep } from './SkillCard'
import { Check, Dot, ErrorLine, danger, field, link, primary, prow, sec, sheetGroup, t2 } from '../ui'

export type LogTarget =
  | { mode: 'log'; skill: ActiveSkill }
  | { mode: 'explore'; category: Category }
  | { mode: 'edit'; session: DaySession }

type DateChoice = 'today' | 'yesterday' | 'earlier'
const DATE_OPTIONS = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: 'earlier', label: 'Earlier…' },
] as const

export function LogSheet({
  open,
  target,
  today,
  onClose,
  onSaved,
  onOpenSkill,
}: {
  open: boolean
  target: LogTarget | null
  today: string
  onClose: () => void
  onSaved: () => void
  onOpenSkill?: (skillId: number) => void
}) {
  return (
    <Sheet open={open} onClose={onClose}>
      {target && (
        <LogForm
          key={target.mode === 'edit' ? `e${target.session.id}` : target.mode === 'log' ? `l${target.skill.skill_id}` : `x${target.category}`}
          target={target}
          today={today}
          onClose={onClose}
          onSaved={onSaved}
          onOpenSkill={onOpenSkill}
        />
      )}
    </Sheet>
  )
}

function LogForm({
  target,
  today,
  onClose,
  onSaved,
  onOpenSkill,
}: {
  target: LogTarget
  today: string
  onClose: () => void
  onSaved: () => void
  onOpenSkill?: (skillId: number) => void
}) {
  const toast = useToast()
  const edit = target.mode === 'edit' ? target.session : null
  const initialSkill = target.mode === 'log' ? target.skill.skill_id : edit ? edit.skill_id : null
  const [skillId, setSkillId] = useState<number | null>(initialSkill)
  const [skillName, setSkillName] = useState<string>(target.mode === 'log' ? target.skill.name : edit?.skill?.name ?? '')
  const [steps, setSteps] = useState<Step[] | null>(null)
  const [stepId, setStepId] = useState<number | null>(edit ? edit.step_id : null)
  const [day, setDay] = useState<string>(edit ? edit.played_on : today)
  const [choice, setChoice] = useState<DateChoice>(() => {
    const d = edit ? edit.played_on : today
    return d === today ? 'today' : d === addDays(today, -1) ? 'yesterday' : 'earlier'
  })
  const [note, setNote] = useState(edit?.note ?? '')
  const [all, setAll] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const optional = target.mode === 'explore' || (edit !== null && edit.step_id === null)

  // Load the chosen skill's steps and preselect the last logged one (or step 1) when logging.
  useEffect(() => {
    setSteps(null)
    if (skillId === null) return
    let live = true
    fetchSteps(skillId)
      .then((st) => {
        if (!live) return
        setSteps(st)
        if (target.mode === 'log') {
          const pos = currentStep(target.skill) || 1
          setStepId(st.find((x) => x.position === pos)?.id ?? st[0]?.id ?? null)
        }
      })
      .catch((e) => live && setError(friendly(e)))
    return () => {
      live = false
    }
  }, [skillId])

  const pickStep = (id: number) => setStepId(optional && stepId === id ? null : id)

  const input = (): SessionInput | null =>
    skillId === null ? null : { skillId, stepId, playedOn: day, note: note.trim() || null }

  async function save() {
    const s = input()
    if (!s || saving) return
    setSaving(true)
    setError(null)
    try {
      if (edit) await updateSession(edit.id, s)
      else await logSession(s)
      const pos = steps?.find((x) => x.id === s.stepId)?.position
      toast.show(edit ? 'Saved' : pos ? `Logged · step ${pos}` : 'Logged')
      onSaved()
      onClose()
    } catch (e) {
      setError(friendly(e))
    } finally {
      setSaving(false)
    }
  }

  async function remove() {
    if (!edit || saving) return
    const s: SessionInput = { skillId: edit.skill_id, stepId: edit.step_id, playedOn: edit.played_on, note: edit.note }
    setSaving(true)
    setError(null)
    try {
      await deleteSession(edit.id)
      onSaved()
      onClose()
      toast.show('Session deleted', () => {
        restoreSession(s).then(onSaved, () => toast.show('Couldn’t restore it. Check your connection.'))
      })
    } catch (e) {
      setError(friendly(e))
      setSaving(false)
    }
  }

  if (all && steps) {
    return (
      <AllSteps
        steps={steps}
        stepId={stepId}
        onBack={() => setAll(false)}
        onPick={(id) => {
          pickStep(id)
          setTimeout(() => setAll(false), 200)
        }}
      />
    )
  }

  const canSave = skillId !== null && !saving && (optional || stepId !== null || (steps !== null && steps.length === 0))

  return (
    <div className="pb-1">
      <div className="mt-3 flex items-center justify-between gap-3 px-1">
        <h2 className="m-0 min-w-0 text-[22px] font-bold leading-7 tracking-[-0.012em]">
          {skillId !== null ? skillName : `Explore ${CATEGORY_LABEL[(target as { category: Category }).category]}`}
        </h2>
        {skillId !== null && onOpenSkill && (
          <button type="button" className={`${link} shrink-0`} onClick={() => onOpenSkill(skillId)}>
            Skill
          </button>
        )}
      </div>

      {target.mode === 'explore' && (
        <ExplorePicker
          category={target.category}
          value={skillId}
          onChange={(id, name) => {
            setSkillId(id)
            setSkillName(name)
            setStepId(null)
          }}
        />
      )}

      {skillId !== null && (
        <>
          <div className={sec}>
            <span>Step{optional ? ' · optional' : ''}</span>
            {steps && steps.length > 3 && (
              <button type="button" className={link} onClick={() => setAll(true)}>
                All {steps.length}
              </button>
            )}
          </div>
          {steps === null ? (
            <div className={`${sheetGroup} py-3 ${t2}`}>Loading steps…</div>
          ) : steps.length === 0 ? (
            <div className={`${sheetGroup} py-3 ${t2}`}>No steps yet. Add them under Skill.</div>
          ) : (
            <div className={sheetGroup}>
              {ladder(steps, stepId).map((st) => (
                <StepRow key={st.id} step={st} on={st.id === stepId} onClick={() => pickStep(st.id)} />
              ))}
            </div>
          )}
        </>
      )}

      <div className="mt-4">
        <Segmented
          options={DATE_OPTIONS}
          value={choice}
          onChange={(v) => {
            setChoice(v)
            if (v === 'today') setDay(today)
            else if (v === 'yesterday') setDay(addDays(today, -1))
            else if (day >= addDays(today, -1)) setDay(addDays(today, -2))
          }}
        />
      </div>
      {choice === 'earlier' && (
        <input
          type="date"
          aria-label="Date"
          className={`${field} mt-2 [color-scheme:dark]`}
          value={day}
          max={today}
          onChange={(e) => e.target.value && e.target.value <= today && setDay(e.target.value)}
        />
      )}
      <input
        className={`${field} mt-2`}
        placeholder="Note: how did it go?"
        aria-label="Note"
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />

      <button type="button" className={`${primary} mt-4`} disabled={!canSave} onClick={save}>
        {saving ? 'Saving…' : edit ? 'Save' : 'Log practice'}
      </button>
      {edit && (
        <button type="button" className={`${danger} mt-2`} disabled={saving} onClick={remove}>
          Delete
        </button>
      )}
      <ErrorLine text={error} />
    </div>
  )
}

/** Previous, chosen and next step (clamped at the ends); all of them when there are 3 or fewer. */
function ladder(steps: Step[], stepId: number | null): Step[] {
  if (steps.length <= 3) return steps
  const i = Math.max(0, steps.findIndex((s) => s.id === stepId))
  const lo = Math.max(0, Math.min(i - 1, steps.length - 3))
  return steps.slice(lo, lo + 3)
}

function StepRow({ step, on, onClick, rowRef }: { step: Step; on: boolean; onClick: () => void; rowRef?: React.Ref<HTMLButtonElement> }) {
  return (
    <button ref={rowRef} type="button" className={`${prow} press`} aria-pressed={on} onClick={onClick}>
      <span className="w-[18px] shrink-0 text-[15px] tabular-nums text-[rgba(235,235,245,.6)]">{step.position}</span>
      <span className={`min-w-0 flex-1 text-[15px] leading-5 ${on ? 'font-semibold' : ''}`}>{step.title}</span>
      <Check on={on} />
    </button>
  )
}

/** The whole step list, filling the sheet. Opens scrolled to the chosen step. */
function AllSteps({ steps, stepId, onBack, onPick }: { steps: Step[]; stepId: number | null; onBack: () => void; onPick: (id: number) => void }) {
  const chosen = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    chosen.current?.scrollIntoView({ block: 'center' })
  }, [])
  return (
    <div className="pb-1">
      <div className="sticky top-0 z-10 -mx-1 grid h-11 grid-cols-[80px_1fr_80px] items-center bg-[rgba(44,44,46,.96)] px-1 text-[17px] reduced-transparency:bg-[#1C1C1E]">
        <button type="button" className="press justify-self-start text-[17px] text-[#30D158]" onClick={onBack}>
          ‹ Back
        </button>
        <b className="text-center font-semibold">Step</b>
        <span />
      </div>
      <div className={`${sheetGroup} mt-1.5`}>
        {steps.map((st) => (
          <StepRow key={st.id} rowRef={st.id === stepId ? chosen : undefined} step={st} on={st.id === stepId} onClick={() => onPick(st.id)} />
        ))}
      </div>
    </div>
  )
}

/** Exploring: any backlog or done skill of the category, or a new one. */
function ExplorePicker({ category, value, onChange }: { category: Category; value: number | null; onChange: (id: number, name: string) => void }) {
  const pool = usePool()
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const options = useMemo(
    () => (pool.data ?? []).filter((s) => s.category === category && (s.state === 'backlog' || s.state === 'done')),
    [pool.data, category],
  )

  async function create() {
    const n = name.trim()
    if (!n) return
    try {
      const id = await addSkill({ name: n, category, steps: [] })
      setAdding(false)
      setName('')
      pool.reload()
      onChange(id, n)
    } catch (e) {
      setError(friendly(e))
    }
  }

  return (
    <>
      <div className={sec}>Skill</div>
      <div className={sheetGroup}>
        {pool.data === null && <div className={`py-3 ${t2}`}>Loading…</div>}
        {options.map((s) => (
          <button key={s.skill_id} type="button" className={`${prow} press`} onClick={() => onChange(s.skill_id, s.name)}>
            <Dot category={s.category} hollow={s.state !== 'done'} />
            <span className={`min-w-0 flex-1 text-[15px] leading-5 ${value === s.skill_id ? 'font-semibold' : ''}`}>
              {s.name}
              {s.state === 'done' && <span className={t2}> · done</span>}
            </span>
            <Check on={value === s.skill_id} />
          </button>
        ))}
        {adding ? (
          <div className={`${prow} gap-2`}>
            <input autoFocus className={field} placeholder="Skill name" aria-label="New skill name" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && create()} />
            <button type="button" className={`${link} shrink-0 px-1`} disabled={!name.trim()} onClick={create}>
              Add
            </button>
          </div>
        ) : (
          <button type="button" className={`${prow} press text-[15px] text-[#30D158]`} onClick={() => setAdding(true)}>
            New skill…
          </button>
        )}
      </div>
      <ErrorLine text={error ?? pool.error} />
    </>
  )
}
