// One active skill on Today: kicker, name and step on the left, this month's calendar on the right,
// the step bar across. Every card has the same text height; long text ends in "…".
import { useLayoutEffect, useRef, useState } from 'react'
import { MonthCal } from '../MonthCal'
import { CAT_COLOR, CATEGORY_LABEL, shortDate } from '../labels'
import type { ActiveSkill } from '../queries'

const clamp = (lines: number) =>
  ({ display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: lines, overflow: 'hidden' }) as const

/** The grey line under the name. */
export function cardLine(s: ActiveSkill): string {
  if (s.state === 'done') {
    return s.category_exploring
      ? `Done · try anything in ${CATEGORY_LABEL[s.category]} until the review`
      : `Done${s.done_on ? ` ${shortDate(s.done_on)}` : ''}`
  }
  const last = s.recent.find((r) => r.position !== null)
  if (!last) return `Not started · ${s.step_count} step${s.step_count === 1 ? '' : 's'}`
  return `Step ${last.position} of ${s.step_count}${last.title ? ` · ${last.title}` : ''}`
}

/** 1-based current step (0 when not started). */
export function currentStep(s: ActiveSkill): number {
  return s.recent.find((r) => r.position !== null)?.position ?? 0
}

export function StepBar({ count, current, color, allDone = false }: { count: number; current: number; color: string; allDone?: boolean }) {
  if (count === 0) return null
  return (
    <div className="mt-3 flex gap-[3px]" aria-hidden>
      {Array.from({ length: count }, (_, i) => {
        const n = i + 1
        const bg = allDone || n < current ? `${color}66` : n === current ? color : '#38383a'
        return <i key={n} className="block h-[5px] flex-1 rounded-[3px]" style={{ background: bg }} />
      })}
    </div>
  )
}

export function SkillCard({
  skill: s,
  month,
  hits,
  today,
  weekStart,
  onTap,
}: {
  skill: ActiveSkill
  month: string
  hits: Set<string>
  today: string
  weekStart: number
  onTap: () => void
}) {
  const color = CAT_COLOR[s.category]
  const name = useRef<HTMLDivElement>(null)
  const [greyLines, setGreyLines] = useState(2)

  // The grey text gets 2 lines, or 1 when the name wraps to 2.
  useLayoutEffect(() => {
    const el = name.current
    if (!el) return
    const check = () => setGreyLines(el.getBoundingClientRect().height > 25 ? 1 : 2)
    check()
    const ro = new ResizeObserver(check)
    ro.observe(el)
    return () => ro.disconnect()
  }, [s.name])

  const done = s.state === 'done'
  return (
    <button type="button" onClick={onTap} className="press block w-full rounded-[22px] bg-[#1C1C1E] p-4 text-left" data-category={s.category}>
      <div className="flex items-center gap-3.5">
        <div className="h-[78px] min-w-0 flex-1 overflow-hidden">
          <div className="truncate text-[13px] font-semibold uppercase leading-[18px] tracking-[.02em]" style={{ color }}>
            {CATEGORY_LABEL[s.category]}
            {done && s.category_exploring ? ' · exploring' : ''}
          </div>
          <div ref={name} className="text-[15px] font-semibold leading-5" style={clamp(2)}>
            {s.name}
          </div>
          <div className="mt-0.5 text-[13px] leading-[18px] text-[rgba(235,235,245,.6)]" style={clamp(greyLines)}>
            {cardLine(s)}
          </div>
        </div>
        <MonthCal month={month} hits={hits} color={color} today={today} weekStart={weekStart} label={`${CATEGORY_LABEL[s.category]} this month`} />
      </div>
      <StepBar count={s.step_count} current={currentStep(s)} color={color} allDone={done} />
    </button>
  )
}
