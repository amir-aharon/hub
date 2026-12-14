// "Tag the day": Deficit · Even · Surplus for one day, on its own pager. The tile slides
// through the last 14 days while the rest of the screen stays on the viewed day. It only
// reads and writes day_tags; it never touches the food log.
import { useEffect, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { useToast, usePager } from '../../../ui/motion'
import { check, useQuery } from '../../../lib/query'
import { addDays, num } from '../../../lib/format'
import { nutrition } from '../../../lib/supabase'
import type { DailySummaryRow, Status } from '../queries'
import { clearTag, setTag } from '../writes'
import { ORANGE, STATUS_COLOR, T2, fmt, shortDay, weekday } from './util'

const STATUSES: Status[] = ['deficit', 'even', 'surplus']
const COLOR = STATUS_COLOR
const TINT: Record<Status, string> = { deficit: 'rgba(48,209,88,.18)', even: 'rgba(235,235,245,.14)', surplus: 'rgba(255,159,10,.18)' }
const cap = (s: string) => s[0].toUpperCase() + s.slice(1)

/** How many days back the tile pages (today − 13 … today). */
const SPAN = 13

type Rows = { low: string; byDay: Map<string, DailySummaryRow> }
type Over = { base: Rows | null; tags: Map<string, Status | null> }

function names(list: string[]): string {
  return list.length === 1 ? list[0] : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`
}

export function TagTile({
  viewedDay,
  today,
  revision,
  onDayChange,
  onTagged,
}: {
  viewedDay: string
  today: string
  /** Changes when the viewed day's food does, so the provisional status is re-read. */
  revision?: string
  onDayChange?: (day: string) => void
  /** After a tag was saved or cleared (the week strip reloads). */
  onTagged?: () => void
}) {
  const toast = useToast()
  const earliest = addDays(today, -SPAN)

  // tagDay follows the viewed day; the tile's own paging moves it away until the next change.
  const [tag, setTagState] = useState({ viewed: viewedDay, day: viewedDay })
  let tagDay = tag.day
  if (tag.viewed !== viewedDay) {
    tagDay = viewedDay
    setTagState({ viewed: viewedDay, day: viewedDay })
  }
  const go = (day: string) => setTagState({ viewed: viewedDay, day })

  useEffect(() => {
    onDayChange?.(tagDay)
  }, [tagDay]) // eslint-disable-line react-hooks/exhaustive-deps

  // The window's rows in one read: the last 14 days (or back to an older viewed day).
  const low = viewedDay < earliest ? viewedDay : earliest
  const q = useQuery<Rows>(async () => {
    const rows = (check(await nutrition().from('daily_summary').select('*').gte('day', low).lte('day', today)) ?? []) as DailySummaryRow[]
    return { low, byDay: new Map(rows.map((r) => [r.day, r])) }
  }, [low, today])
  const rows = q.data
  const first = useRef(true)
  useEffect(() => {
    if (first.current) first.current = false
    else q.reload()
  }, [revision]) // eslint-disable-line react-hooks/exhaustive-deps

  // Optimistic tags sit on top of the loaded rows until the next load replaces them.
  const [over, setOver] = useState<Over>({ base: null, tags: new Map() })
  const overs = rows && over.base === rows ? over.tags : null
  const tagOf = (day: string): Status | null => {
    if (overs?.has(day)) return overs.get(day) ?? null
    return rows?.byDay.get(day)?.tag_status ?? null
  }
  const provOf = (day: string): Status | null => rows?.byDay.get(day)?.provisional_status ?? null

  const pager = usePager({
    canPrev: tagDay > earliest,
    canNext: tagDay < today,
    onPrev: () => go(addDays(tagDay, -1)),
    onNext: () => go(addDays(tagDay, 1)),
  })

  // ---- tapping ----
  const [popped, setPopped] = useState<{ day: string; status: Status } | null>(null)
  const chain = useRef<Promise<void>>(Promise.resolve())
  const inflight = useRef(0)
  const latest = useRef({ rows, onTagged })
  latest.current = { rows, onTagged }

  const tap = (status: Status) => {
    if (!rows) return
    const day = tagDay
    const had = tagOf(day)
    const next = had === status ? null : status
    setPopped(next ? { day, status: next } : null)
    const base = rows
    setOver((o) => {
      const tags = new Map(o.base === base ? o.tags : [])
      tags.set(day, next)
      return { base, tags }
    })
    // Writes run one after the other so quick taps land in order.
    inflight.current += 1
    chain.current = chain.current.then(async () => {
      let saved = false
      try {
        if (next) await setTag(day, next)
        else await clearTag(day)
        saved = true
      } catch (e) {
        setOver((o) => {
          if (o.base !== base) return o
          const tags = new Map(o.tags)
          tags.set(day, had)
          return { base, tags }
        })
        toast.show("Couldn't save the tag.")
      } finally {
        // Reload only once the chain has drained, so a later tap's override isn't dropped.
        inflight.current -= 1
        if (inflight.current === 0) q.reload()
      }
      // Outside the write's try: a throwing callback is not a failed save, and must not break the chain.
      if (saved) {
        try {
          latest.current.onTagged?.()
        } catch (e) {
          console.error(e)
        }
      }
    })
  }

  // ---- reading ----
  const row = rows?.byDay.get(tagDay) ?? null
  const tagged = tagOf(tagDay)
  const prov = tagged ? null : provOf(tagDay)
  const isToday = tagDay === today
  const pend = num(row?.pending_count) ?? 0
  const hasBudget = row ? num(row.budget) !== null : true
  const title = (isToday ? 'Today · ' : tagDay === addDays(today, -1) ? 'Yesterday · ' : '') + shortDay(tagDay)

  const untagged: string[] = []
  const older: string[] = []
  if (isToday && rows) {
    for (let d = addDays(today, -SPAN); d < today; d = addDays(d, 1)) {
      if (!tagOf(d) && provOf(d)) (d >= addDays(today, -6) ? untagged : older).push(d)
    }
  }
  // Weekday names for the last week; anything older is counted so the line stays short.
  const nudge = untagged.length
    ? ` ${names(untagged.map(weekday))} ${untagged.length === 1 ? "isn't" : "aren't"} tagged yet${older.length ? ` (and ${older.length} earlier)` : ''}. Slide back to tag.`
    : older.length
      ? ` ${older.length} earlier ${older.length === 1 ? 'day isn' : 'days aren'}'t tagged yet. Slide back to tag.`
      : ''
  const pendTxt = pend ? ` ${pend} meal${pend === 1 ? '' : 's'} still to estimate, so this may move.` : ''
  const mid = num(row?.kcal_mid) ?? 0
  let note: string
  if (!rows) note = ''
  else if (tagged) {
    const food = provOf(tagDay)
    note = `Your tag wins over the estimate${food && food !== tagged ? ` (the food says ${food})` : ''}. Tap it again to go back.`
  } else if (!hasBudget) note = 'No budget yet, so no estimate. You can still tag the day.'
  else if (!prov) note = `${pend ? 'Only a meal to estimate so far.' : 'Nothing logged yet.'} Tag it if you remember how the day went.`
  else if (isToday) note = `From the food so far. Tag it tonight or tomorrow.${pendTxt}`
  else note = `Reads as ${prov} from ~${fmt(mid)} kcal. Dinner often goes unlogged. What was it really?${pendTxt}`
  note += nudge

  const stateText = tagged ? 'Tagged' : prov ? 'Estimate' : pend > 0 ? 'Estimate pending' : ''

  return (
    <div className="rounded-[22px] bg-[#1C1C1E] p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="m-0 text-xl font-bold leading-[25px] tracking-[-0.012em]">Tag the day</h2>
        <span className="text-[13px] font-semibold" style={{ color: tagged ? T2 : ORANGE }}>
          {stateText}
        </span>
      </div>
      <motion.div {...pager.bind} style={{ ...pager.bind.style, x: pager.x, opacity: pager.opacity }} className="mt-2">
        <div className="flex items-center justify-between">
          <button
            type="button"
            aria-label="Previous day"
            disabled={tagDay <= earliest}
            onClick={() => go(addDays(tagDay, -1))}
            className="press h-8 w-9 rounded-[10px] bg-[rgba(120,120,128,.24)] text-xl font-semibold text-white disabled:opacity-25"
          >
            ‹
          </button>
          <span className="text-[15px] font-semibold">{title}</span>
          <button
            type="button"
            aria-label="Next day"
            disabled={tagDay >= today}
            onClick={() => go(addDays(tagDay, 1))}
            className="press h-8 w-9 rounded-[10px] bg-[rgba(120,120,128,.24)] text-xl font-semibold text-white disabled:opacity-25"
          >
            ›
          </button>
        </div>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {STATUSES.map((s) => {
            const isTagged = tagged === s
            const est = !tagged && prov === s
            const col = COLOR[s]
            return (
              <button
                key={s}
                type="button"
                aria-pressed={isTagged}
                disabled={!rows}
                onClick={() => tap(s)}
                className="press flex h-[68px] flex-col items-center justify-center gap-1 rounded-[16px] bg-[rgba(120,120,128,.24)] text-center"
                style={{
                  background: isTagged ? TINT[s] : undefined,
                  boxShadow: isTagged ? `inset 0 0 0 2px ${col}` : undefined,
                  outline: est ? `2px dashed ${col}` : undefined,
                  outlineOffset: est ? -2 : undefined,
                }}
              >
                <i
                  key={popped && popped.day === tagDay && popped.status === s ? 'pop' : 'rest'}
                  className={`block h-3 w-3 rounded-full ${popped && popped.day === tagDay && popped.status === s ? 'tag-pop' : ''}`}
                  style={{ background: col }}
                />
                <b className="text-[15px] font-semibold">{cap(s)}</b>
                <small className="min-h-[14px] text-xs leading-[14px]" style={{ color: T2 }}>
                  {isTagged ? 'tagged' : est ? 'estimate' : ''}
                </small>
              </button>
            )
          })}
        </div>
        <div className="mt-2.5 min-h-[18px] text-[13px] leading-[18px]" style={{ color: T2 }}>
          {q.error ? (
            <span style={{ color: '#FF453A' }}>
              Couldn't load ·{' '}
              <button type="button" onClick={() => q.reload()} className="font-semibold underline">
                Retry
              </button>
            </span>
          ) : (
            note
          )}
        </div>
      </motion.div>
    </div>
  )
}
