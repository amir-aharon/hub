import { useEffect, useState } from 'react'
import { Button, ErrorNote, Input, Loading } from '../../ui'
import { CATEGORIES, STATE_LABEL, type Category } from './labels'
import { Chip, FieldLabel, Sheet } from './parts'
import { addSkill, fetchSkill, friendly, markDone, saveSteps, setSkillState, updateSkill, type SkillDetail } from './queries'

type DraftStep = { key: string; id?: number; title: string }

let keySeq = 0
const newKey = () => `k${++keySeq}`

/** Create a skill (skillId null) or edit one: name, category, ordered steps, state actions. */
export function SkillEditor({ skillId, onClose, onSaved }: {
  skillId: number | null
  onClose: () => void
  onSaved: () => void
}) {
  const [skill, setSkill] = useState<SkillDetail | null>(null)
  const [loading, setLoading] = useState(skillId !== null)
  const [name, setName] = useState('')
  const [category, setCategory] = useState<Category | null>(null)
  const [steps, setSteps] = useState<DraftStep[]>([])
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (skillId === null) return
    fetchSkill(skillId)
      .then((s) => {
        setSkill(s)
        if (s) {
          setName(s.name)
          setCategory(s.category)
          setSteps(s.steps.map((st) => ({ key: newKey(), id: st.id, title: st.title })))
        }
      })
      .catch((e) => setError(friendly(e)))
      .finally(() => setLoading(false))
  }, [skillId])

  const categoryLocked = skill?.state === 'in_progress'
  const canSave = name.trim() !== '' && category !== null && steps.every((s) => s.title.trim() !== '') && !saving

  function move(i: number, d: -1 | 1) {
    const j = i + d
    if (j < 0 || j >= steps.length) return
    const next = [...steps]
    ;[next[i], next[j]] = [next[j], next[i]]
    setSteps(next)
  }

  function insertAfter(i: number) {
    const next = [...steps]
    next.splice(i + 1, 0, { key: newKey(), title: '' })
    setSteps(next)
  }

  async function save() {
    if (!canSave || category === null) return
    setSaving(true)
    setError(null)
    try {
      if (skillId === null) {
        await addSkill({ name, category, steps: steps.map((s) => s.title.trim()) })
      } else {
        await updateSkill(skillId, { name, ...(categoryLocked ? {} : { category }) })
        await saveSteps(skillId, steps.map((s) => (s.id ? { id: s.id, title: s.title.trim() } : { title: s.title.trim() })))
      }
      onSaved()
      onClose()
    } catch (e) {
      setError(friendly(e))
    } finally {
      setSaving(false)
    }
  }

  async function act(fn: () => Promise<void>, confirmText: string) {
    if (!window.confirm(confirmText)) return
    setSaving(true)
    setError(null)
    try {
      await fn()
      onSaved()
      onClose()
    } catch (e) {
      setError(friendly(e))
      setSaving(false)
    }
  }

  return (
    <Sheet title={skillId === null ? 'New skill' : skill?.name ?? 'Skill'} onClose={onClose}>
      {loading ? <Loading /> : (
        <>
          {skill && <div className="mb-3 text-xs text-zinc-500">{STATE_LABEL[skill.state]}</div>}

          <FieldLabel>Name</FieldLabel>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Singles 16ths" />

          <FieldLabel>Category</FieldLabel>
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((c) => (
              <Chip key={c.id} on={category === c.id} disabled={categoryLocked && category !== c.id} onClick={() => setCategory(c.id)}>
                {c.label}
              </Chip>
            ))}
          </div>
          {categoryLocked && <p className="mt-1 text-xs text-zinc-500">Category can't change while the skill is in progress.</p>}

          <FieldLabel>Steps (the last one is "good enough")</FieldLabel>
          <ol className="space-y-1.5">
            {steps.map((s, i) => (
              <li key={s.key} className="flex items-center gap-1.5">
                <span className="w-5 shrink-0 text-right text-xs tabular-nums text-zinc-500">{i + 1}</span>
                <Input
                  value={s.title}
                  aria-label={`Step ${i + 1}`}
                  onChange={(e) => setSteps(steps.map((x) => (x.key === s.key ? { ...x, title: e.target.value } : x)))}
                />
                <IconBtn label="Move up" onClick={() => move(i, -1)} disabled={i === 0}>↑</IconBtn>
                <IconBtn label="Move down" onClick={() => move(i, 1)} disabled={i === steps.length - 1}>↓</IconBtn>
                <IconBtn label="Insert step below" onClick={() => insertAfter(i)}>+</IconBtn>
                <IconBtn label="Remove step" onClick={() => setSteps(steps.filter((x) => x.key !== s.key))}>✕</IconBtn>
              </li>
            ))}
          </ol>
          <button type="button" onClick={() => insertAfter(steps.length - 1)} className="mt-2 text-sm text-emerald-400">
            + Add step
          </button>

          <div className="mt-3"><ErrorNote error={error} /></div>

          <Button variant="primary" className="mt-4 w-full" onClick={save} disabled={!canSave}>
            {saving ? 'Saving…' : 'Save'}
          </Button>

          {skill && (
            <div className="mt-3 flex flex-wrap gap-2">
              {skill.state === 'in_progress' && (
                <Button variant="secondary" size="sm" disabled={saving}
                  onClick={() => act(() => markDone(skill.id), `Mark "${skill.name}" done?`)}>Mark done</Button>
              )}
              {skill.state === 'backlog' && (
                <Button variant="ghost" size="sm" disabled={saving}
                  onClick={() => act(() => setSkillState(skill.id, 'passed_on'), `Pass on "${skill.name}"? It stays in the pool, hidden from the backlog.`)}>Pass on</Button>
              )}
              {skill.state === 'passed_on' && (
                <Button variant="secondary" size="sm" disabled={saving}
                  onClick={() => act(() => setSkillState(skill.id, 'backlog'), `Restore "${skill.name}" to the backlog?`)}>Restore to backlog</Button>
              )}
            </div>
          )}
        </>
      )}
    </Sheet>
  )
}

function IconBtn({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: string }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled}
      className="h-10 w-8 shrink-0 rounded-lg text-zinc-400 hover:bg-zinc-800 disabled:opacity-30">
      {children}
    </button>
  )
}
