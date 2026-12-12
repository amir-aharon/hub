import { useEffect, useMemo, useState } from 'react'
import { Button, ErrorNote, Input } from '../../ui'
import { addDays } from '../../lib/format'
import { fetchLocalToday } from '../../lib/query'
import { CATEGORY_LABEL, shortDate, type Category } from './labels'
import { Chip, FieldLabel, Sheet } from './parts'
import {
  addSkill, deleteSession, fetchSteps, friendly, logSession, updateSession, usePool,
  type DaySession, type Step,
} from './queries'

const MINUTES = [10, 15, 20, 30, 45, 60]

export type LogSheetProps =
  | { mode: 'active'; skill: { skill_id: number; name: string }; onClose: () => void; onSaved: () => void }
  | { mode: 'exploring'; category: Category; onClose: () => void; onSaved: () => void }
  | { mode: 'edit'; session: DaySession; onClose: () => void; onSaved: () => void }

export function LogSheet(props: LogSheetProps) {
  const { onClose, onSaved } = props
  const initialSkill =
    props.mode === 'active' ? props.skill.skill_id : props.mode === 'edit' ? props.session.skill_id : null
  const [skillId, setSkillId] = useState<number | null>(initialSkill)
  const [steps, setSteps] = useState<Step[]>([])
  const [stepId, setStepId] = useState<number | null>(props.mode === 'edit' ? props.session.step_id : null)
  const [minutes, setMinutes] = useState<number | null>(props.mode === 'edit' ? props.session.minutes : null)
  const [customMinutes, setCustomMinutes] = useState(false)
  const [today, setToday] = useState<string | null>(null)
  const [day, setDay] = useState<string | null>(props.mode === 'edit' ? props.session.played_on : null)
  const [customDay, setCustomDay] = useState(false)
  const [note, setNote] = useState(props.mode === 'edit' ? props.session.note ?? '' : '')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    fetchLocalToday().then((t) => {
      setToday(t)
      setDay((d) => d ?? t)
    }).catch((e) => setError(friendly(e)))
  }, [])

  useEffect(() => {
    setSteps([])
    if (skillId === null) return
    fetchSteps(skillId).then(setSteps).catch((e) => setError(friendly(e)))
  }, [skillId])

  const stepRequired = props.mode === 'active'
  const canSave = skillId !== null && minutes !== null && minutes > 0 && day !== null
    && (!stepRequired || stepId !== null) && !saving

  const title =
    props.mode === 'active' ? `Log · ${props.skill.name}`
    : props.mode === 'exploring' ? `Explore · ${CATEGORY_LABEL[props.category]}`
    : `Edit · ${props.session.skill?.name ?? 'session'}`

  async function save() {
    if (!canSave || skillId === null || minutes === null || day === null) return
    setSaving(true)
    setError(null)
    try {
      const input = { skillId, stepId, playedOn: day, minutes, note: note.trim() || null }
      if (props.mode === 'edit') await updateSession(props.session.id, input)
      else await logSession(input)
      onSaved()
      onClose()
    } catch (e) {
      setError(friendly(e))
    } finally {
      setSaving(false)
    }
  }

  async function remove() {
    if (props.mode !== 'edit') return
    if (!window.confirm('Delete this session?')) return
    setSaving(true)
    try {
      await deleteSession(props.session.id)
      onSaved()
      onClose()
    } catch (e) {
      setError(friendly(e))
      setSaving(false)
    }
  }

  const yesterday = today ? addDays(today, -1) : null

  return (
    <Sheet title={title} onClose={onClose}>
      {props.mode === 'exploring' && (
        <ExploreSkillPicker category={props.category} value={skillId} onChange={(id) => { setSkillId(id); setStepId(null) }} />
      )}

      {skillId !== null && (
        <>
          <FieldLabel>Step{stepRequired ? '' : ' (optional)'}</FieldLabel>
          {steps.length === 0 ? (
            <p className="text-sm text-zinc-500">No steps yet.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {steps.map((s) => (
                <Chip key={s.id} on={stepId === s.id} onClick={() => setStepId(stepRequired || stepId !== s.id ? s.id : null)}>
                  {s.position} · {s.title}
                </Chip>
              ))}
            </div>
          )}
        </>
      )}

      <FieldLabel>Minutes</FieldLabel>
      <div className="flex flex-wrap items-center gap-1.5">
        {MINUTES.map((m) => (
          <Chip key={m} on={!customMinutes && minutes === m} onClick={() => { setCustomMinutes(false); setMinutes(m) }}>{m}</Chip>
        ))}
        <Chip on={customMinutes} onClick={() => setCustomMinutes(true)}>…</Chip>
        {customMinutes && (
          <Input
            type="number" inputMode="numeric" min={1} max={600} aria-label="Minutes"
            className="!w-24" value={minutes ?? ''}
            onChange={(e) => setMinutes(e.target.value ? Number(e.target.value) : null)}
          />
        )}
      </div>

      <FieldLabel>Date</FieldLabel>
      <div className="flex flex-wrap items-center gap-1.5">
        <Chip on={!customDay && day === today} onClick={() => { setCustomDay(false); setDay(today) }}>Today</Chip>
        <Chip on={!customDay && day === yesterday} onClick={() => { setCustomDay(false); setDay(yesterday) }}>Yesterday</Chip>
        <Chip on={customDay || (day !== null && day !== today && day !== yesterday)} onClick={() => setCustomDay(true)}>
          {day && day !== today && day !== yesterday ? shortDate(day) : '…'}
        </Chip>
        {customDay && (
          <Input type="date" aria-label="Date" className="!w-40" value={day ?? ''} max={today ?? undefined}
            onChange={(e) => setDay(e.target.value || null)} />
        )}
      </div>

      <FieldLabel>Note (optional)</FieldLabel>
      <textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        rows={2}
        className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-base text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none"
        placeholder="how it went"
      />

      <div className="mt-3"><ErrorNote error={error} /></div>

      <div className="mt-4 flex gap-2">
        {props.mode === 'edit' && (
          <Button variant="danger" onClick={remove} disabled={saving}>Delete</Button>
        )}
        <Button variant="primary" className="flex-1" onClick={save} disabled={!canSave}>
          {saving ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </Sheet>
  )
}

/** Exploring: any backlog or done skill of the category, or a new one. */
function ExploreSkillPicker({ category, value, onChange }: {
  category: Category
  value: number | null
  onChange: (id: number) => void
}) {
  const pool = usePool()
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const options = useMemo(
    () => (pool.data ?? []).filter((s) => s.category === category && (s.state === 'backlog' || s.state === 'done')),
    [pool.data, category],
  )

  async function create() {
    if (!name.trim()) return
    try {
      const id = await addSkill({ name, category, steps: [] })
      setAdding(false)
      setName('')
      pool.reload()
      onChange(id)
    } catch (e) {
      setError(friendly(e))
    }
  }

  return (
    <>
      <FieldLabel>Skill</FieldLabel>
      <div className="flex flex-wrap gap-1.5">
        {options.map((s) => (
          <Chip key={s.skill_id} on={value === s.skill_id} onClick={() => onChange(s.skill_id)}>
            {s.state === 'done' ? '✓ ' : ''}{s.name}
          </Chip>
        ))}
        <Chip on={adding} onClick={() => setAdding(true)}>+ New skill…</Chip>
      </div>
      {adding && (
        <div className="mt-2 flex gap-2">
          <Input autoFocus placeholder="Skill name" value={name} onChange={(e) => setName(e.target.value)} />
          <Button size="sm" className="!h-10" onClick={create} disabled={!name.trim()}>Add</Button>
        </div>
      )}
      <div className="mt-2"><ErrorNote error={error} /></div>
    </>
  )
}
