// The skill editor sheet: name, category, ordered steps (drag the handle to reorder), and the one state
// action that fits (Mark as done, Undo done, Pass on, Restore). State changes offer Undo, never a confirm.
import { useEffect, useRef, useState } from 'react'
import { Reorder, useDragControls } from 'motion/react'
import { Segmented, Sheet, useToast } from '../../../ui/motion'
import { CATEGORIES, type Category } from '../labels'
import {
  addSkill, fetchSkill, friendly, markDone, saveSkill, setSkillState, undoDone, useActiveSkills, type SkillDetail,
} from '../queries'
import { ErrorLine, field, link, neutral, primary, sec, sheetGroup, t2 } from '../ui'

type Draft = { key: string; id?: number; title: string }
let seq = 0
const key = () => `s${++seq}`

const CAT_OPTIONS = CATEGORIES.map((c) => ({ value: c.id, label: c.id === 'time_feel' ? 'Time' : c.label }))

/** skillId null = a new skill. */
export function SkillEditor({
  open,
  skillId,
  onClose,
  onSaved,
}: {
  open: boolean
  skillId: number | null
  onClose: () => void
  onSaved: () => void
}) {
  // A fresh form each time it opens; the old one stays while the sheet slides away.
  const opens = useRef(0)
  const wasOpen = useRef(false)
  if (open && !wasOpen.current) opens.current++
  wasOpen.current = open
  return (
    <Sheet open={open} onClose={onClose}>
      {opens.current > 0 && <Editor key={`${opens.current}-${skillId ?? 'new'}`} skillId={skillId} onClose={onClose} onSaved={onSaved} />}
    </Sheet>
  )
}

function Editor({ skillId, onClose, onSaved }: { skillId: number | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast()
  const active = useActiveSkills()
  const [skill, setSkill] = useState<SkillDetail | null>(null)
  const [loading, setLoading] = useState(skillId !== null)
  const [name, setName] = useState('')
  const [category, setCategory] = useState<Category>('technique')
  const [steps, setSteps] = useState<Draft[]>([])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const focusKey = useRef<string | null>(null)

  useEffect(() => {
    if (skillId === null) return
    fetchSkill(skillId)
      .then((s) => {
        setSkill(s)
        if (s) {
          setName(s.name)
          setCategory(s.category)
          setSteps(s.steps.map((st) => ({ key: key(), id: st.id, title: st.title })))
        }
      })
      .catch((e) => setError(friendly(e)))
      .finally(() => setLoading(false))
  }, [skillId])

  const locked = skill?.in_cycle === true
  const inOpenCycle = skill !== null && (active.data ?? []).some((a) => a.skill_id === skill.id)
  const canSave = name.trim() !== '' && !busy && !loading

  const addStep = () => {
    const k = key()
    focusKey.current = k
    setSteps([...steps, { key: k, title: '' }])
  }

  async function save() {
    if (!canSave) return
    setBusy(true)
    setError(null)
    // Blank step rows are dropped, not saved.
    const kept = steps.filter((s) => s.title.trim() !== '')
    try {
      if (skillId === null) {
        await addSkill({ name, category, steps: kept.map((s) => s.title.trim()) })
        toast.show('Skill added to the backlog')
      } else {
        await saveSkill(skillId, {
          name: name.trim(),
          category,
          steps: kept.map((s) => (s.id ? { id: s.id, title: s.title.trim() } : { title: s.title.trim() })),
        })
        toast.show('Saved')
      }
      onSaved()
      onClose()
    } catch (e) {
      setError(friendly(e))
    } finally {
      setBusy(false)
    }
  }

  async function act(run: () => Promise<void>, message: string, undo: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try {
      await run()
      onSaved()
      onClose()
      toast.show(message, () => {
        undo().then(onSaved, () => toast.show('Couldn’t undo. Check your connection.'))
      })
    } catch (e) {
      setError(friendly(e))
      setBusy(false)
    }
  }

  const stateButton = () => {
    if (!skill) return null
    const id = skill.id
    if (skill.state === 'in_progress')
      return { label: 'Mark as done', run: () => act(() => markDone(id), `${skill.name} marked done`, () => undoDone(id)) }
    if (skill.state === 'done' && inOpenCycle)
      return { label: 'Undo done', run: () => act(() => undoDone(id), 'Back in progress', () => markDone(id)) }
    if (skill.state === 'backlog')
      return { label: 'Pass on', run: () => act(() => setSkillState(id, 'passed_on'), `Passed on ${skill.name}`, () => setSkillState(id, 'backlog')) }
    if (skill.state === 'passed_on')
      return { label: 'Restore to backlog', run: () => act(() => setSkillState(id, 'backlog'), `${skill.name} is back in the backlog`, () => setSkillState(id, 'passed_on')) }
    return null
  }
  const sb = stateButton()

  return (
    <div className="pb-1">
      <div className="mt-3 flex items-center justify-between gap-3 px-1">
        <h2 className="m-0 text-[22px] font-bold leading-7 tracking-[-0.012em]">{skillId === null ? 'New skill' : 'Edit skill'}</h2>
        <button type="button" className={link} onClick={onClose}>
          Cancel
        </button>
      </div>
      {loading ? (
        <div className={`${t2} mt-4 px-1`}>Loading…</div>
      ) : (
        <>
          <input className={`${field} mt-3`} aria-label="Name" placeholder="e.g. Singles 16ths" value={name} onChange={(e) => setName(e.target.value)} />
          <div className={`mt-2 ${locked ? 'pointer-events-none opacity-50' : ''}`} aria-disabled={locked}>
            <Segmented options={CAT_OPTIONS} value={category} onChange={setCategory} />
          </div>
          {locked && <div className={`${t2} mx-1 mt-1.5`}>Category is fixed once a skill has been in a month.</div>}

          <div className={sec}>
            <span>Steps</span>
            {steps.length > 1 && <span className="text-[13px] font-medium normal-case tracking-normal">drag to reorder</span>}
          </div>
          <div className={sheetGroup}>
            <Reorder.Group axis="y" values={steps} onReorder={setSteps} as="div">
              {steps.map((s, i) => (
                <StepItem
                  key={s.key}
                  draft={s}
                  n={i + 1}
                  autoFocus={focusKey.current === s.key}
                  onTitle={(title) => setSteps(steps.map((x) => (x.key === s.key ? { ...x, title } : x)))}
                  onRemove={() => setSteps(steps.filter((x) => x.key !== s.key))}
                />
              ))}
            </Reorder.Group>
            <button type="button" className="press flex min-h-11 w-full items-center border-t border-[rgba(84,84,88,.6)] text-left text-[15px] text-[#30D158] first:border-t-0" onClick={addStep}>
              Add step
            </button>
          </div>
          <div className={`${t2} mx-1 mt-1.5`}>The last step is “good enough”.</div>

          <button type="button" className={`${primary} mt-4`} disabled={!canSave} onClick={save}>
            {busy ? 'Saving…' : 'Save'}
          </button>
          {sb && (
            <button type="button" className={`${neutral} mt-2`} disabled={busy} onClick={sb.run}>
              {sb.label}
            </button>
          )}
          <ErrorLine text={error} />
        </>
      )}
    </div>
  )
}

function StepItem({
  draft,
  n,
  autoFocus,
  onTitle,
  onRemove,
}: {
  draft: Draft
  n: number
  autoFocus: boolean
  onTitle: (t: string) => void
  onRemove: () => void
}) {
  const controls = useDragControls()
  return (
    <Reorder.Item
      value={draft}
      as="div"
      dragListener={false}
      dragControls={controls}
      className="relative flex min-h-11 items-center gap-2 border-t border-[rgba(84,84,88,.6)] first:border-t-0"
      style={{ backgroundColor: 'rgba(58,58,60,0)' }}
      whileDrag={{ backgroundColor: 'rgba(58,58,60,1)', scale: 1.02 }}
    >
      <button
        type="button"
        aria-label={`Remove step ${n}`}
        onClick={onRemove}
        className="press flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full bg-[#FF453A] text-[15px] font-bold leading-none text-white"
      >
        −
      </button>
      <span className="w-[18px] shrink-0 text-[15px] tabular-nums text-[rgba(235,235,245,.6)]">{n}</span>
      <input
        autoFocus={autoFocus}
        aria-label={`Step ${n}`}
        placeholder="Step"
        className="min-w-0 flex-1 bg-transparent py-2.5 text-[15px] leading-5 text-white outline-none placeholder:text-[rgba(235,235,245,.3)]"
        value={draft.title}
        onChange={(e) => onTitle(e.target.value)}
      />
      <span
        aria-label={`Drag step ${n}`}
        role="button"
        className="flex h-11 w-8 shrink-0 cursor-grab touch-none items-center justify-center text-[18px] text-[rgba(235,235,245,.3)]"
        onPointerDown={(e) => {
          // Keep the sheet itself from starting a drag-to-dismiss.
          e.stopPropagation()
          controls.start(e)
        }}
      >
        ≡
      </span>
    </Reorder.Item>
  )
}
