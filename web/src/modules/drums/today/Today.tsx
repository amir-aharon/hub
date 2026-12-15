// Today: one card per active skill (this month's calendar in the category colour), then Recent.
import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { CATEGORIES, monthName, nextMonth, weekdayLong } from '../labels'
import { useActiveSkills, useCategoryDaysRange, useOpenCycle, useRecent, useToday, type ActiveSkill, type DaySession } from '../queries'
import { ErrorLine, PageHeader, pill, t2, tile } from '../ui'
import { LogSheet, type LogTarget } from './LogSheet'
import { SessionRows } from './Recent'
import { SkillCard } from './SkillCard'
import { SkillEditor } from '../skills/SkillEditor'

const ORDER = Object.fromEntries(CATEGORIES.map((c, i) => [c.id, i])) as Record<string, number>

export default function Today() {
  const t = useToday()
  const cycle = useOpenCycle()
  const skills = useActiveSkills()
  const recent = useRecent(5)
  const today = t.data?.today ?? null
  const month = today ? `${today.slice(0, 8)}01` : null
  const days = useCategoryDaysRange(month, today)

  const [target, setTarget] = useState<LogTarget | null>(null)
  const [logOpen, setLogOpen] = useState(false)
  const [editSkill, setEditSkill] = useState<number | null>(null)
  const [editOpen, setEditOpen] = useState(false)
  const lastSkill = useRef<number | null>(null)
  if (editSkill !== null) lastSkill.current = editSkill

  const reload = () => {
    skills.reload()
    recent.reload()
    days.reload()
    cycle.reload()
  }

  const hits = useMemo(() => {
    const m: Record<string, Set<string>> = { technique: new Set(), coordination: new Set(), time_feel: new Set() }
    for (const d of days.data ?? []) if (d.hit) m[d.category].add(d.day)
    return m
  }, [days.data])

  const cards = useMemo(
    () => [...(skills.data ?? [])].sort((a, b) => ORDER[a.category] - ORDER[b.category] || a.name.localeCompare(b.name)),
    [skills.data],
  )

  const openLog = (x: LogTarget) => {
    setTarget(x)
    setLogOpen(true)
  }
  const openSkill = (id: number) => {
    setLogOpen(false)
    setEditSkill(id)
    setEditOpen(true)
  }
  const tap = (s: ActiveSkill) => {
    if (s.state !== 'done') openLog({ mode: 'log', skill: s })
    else if (s.category_exploring) openLog({ mode: 'explore', category: s.category })
    else openSkill(s.skill_id)
  }

  const error = t.error ?? cycle.error ?? skills.error ?? days.error ?? recent.error
  if (!today || !month) {
    return error ? <ErrorLine text={error} onRetry={t.reload} /> : null
  }
  const c = cycle.data

  return (
    <div>
      <PageHeader kicker={weekdayLong(today)} title="Drums" />
      <ErrorLine text={error} onRetry={reload} />

      {c?.due && (
        <div className={`${tile} mb-3 flex flex-col items-start gap-2.5 p-4`}>
          <div>
            <h2 className="m-0 text-xl font-bold leading-[25px] tracking-[-0.012em]">{monthName(c.label_month)} review is open</h2>
            <div className={t2}>Close the month and pick {monthName(nextMonth(c.label_month))}’s skills.</div>
          </div>
          <Link to="/drums/review" className={pill}>
            Start review
          </Link>
        </div>
      )}

      {!cycle.loading && !c && (
        <div className={`${tile} mb-3 flex flex-col items-start gap-2.5 p-4`}>
          <div>
            <h2 className="m-0 text-xl font-bold leading-[25px] tracking-[-0.012em]">Pick your first skills</h2>
            <div className={t2}>3–4 skills, at least one per category.</div>
          </div>
          <Link to="/drums/review" className={pill}>
            Pick skills
          </Link>
        </div>
      )}

      <div className="flex flex-col gap-3">
        {cards.map((s) => (
          <SkillCard
            key={s.skill_id}
            skill={s}
            month={month}
            hits={hits[s.category]}
            today={today}
            weekStart={t.data!.weekStart}
            onTap={() => tap(s)}
          />
        ))}
      </div>

      {(recent.data ?? []).length > 0 && (
        <>
          <h2 className="mx-1 mb-2.5 mt-[22px] text-xl font-bold leading-[25px] tracking-[-0.012em]">Recent</h2>
          <SessionRows rows={recent.data!} today={today} onOpen={(s: DaySession) => openLog({ mode: 'edit', session: s })} />
        </>
      )}

      <LogSheet
        open={logOpen}
        target={target}
        today={today}
        onClose={() => setLogOpen(false)}
        onSaved={reload}
        onOpenSkill={openSkill}
      />
      <SkillEditor
        open={editOpen}
        skillId={lastSkill.current}
        onClose={() => {
          setEditOpen(false)
          setEditSkill(null)
        }}
        onSaved={reload}
      />
    </div>
  )
}
