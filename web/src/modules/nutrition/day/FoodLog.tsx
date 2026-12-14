// The Food tile: one SwipeRow per entry (tap to edit, swipe left to delete) and a + button.
import { motion } from 'motion/react'
import { SPRING, SwipeRow } from '../../../ui/motion'
import type { FoodEntry } from '../queries'
import { isAddedLater } from '../useDay'
import { ORANGE, clock, entryNums, fmt } from './util'

export type LogRow = {
  entry: FoodEntry
  /** React key; changes when a failed delete has to bring a collapsed row back. */
  key: string
  /** Grows in from height 0 (added or restored since this day was opened). */
  fresh: boolean
  /** Collapsing on its way out (deleted from the sheet). */
  leaving: boolean
}

function RowBody({ e, tz }: { e: FoodEntry; tz: string | null }) {
  const n = entryNums(e)
  const when = tz && isAddedLater(e, tz) ? 'added later' : clock(e.logged_at, tz)
  return (
    <div className="flex w-full items-center gap-3 py-[11px]">
      <span className="block min-w-0 flex-1 text-left">
        <span className="block truncate">{e.description}</span>
        <span className="block text-[13px] leading-[18px] text-[rgba(235,235,245,.6)]">
          {n.pending ? (
            <>
              {when} · <span style={{ color: ORANGE }}>to estimate</span> · Claude fills it in next chat
            </>
          ) : (
            <>
              {when} · {Math.round(n.protein)} g protein{e.kind === 'estimate' ? ' · estimated' : ''}
            </>
          )}
        </span>
      </span>
      {n.pending ? (
        <span
          aria-hidden
          className="flex h-[30px] w-[30px] flex-none items-center justify-center rounded-full border-[1.5px] border-dashed font-bold"
          style={{ borderColor: ORANGE, color: ORANGE }}
        >
          ?
        </span>
      ) : (
        <span className="tabular-nums">{n.lo === n.hi ? fmt(n.lo) : `${fmt(n.lo)}–${fmt(n.hi)}`}</span>
      )}
    </div>
  )
}

export function FoodLog({
  rows,
  tz,
  note,
  loadFailed,
  writeFailed,
  onRetry,
  disabled,
  onAdd,
  onEdit,
  onSwipeDelete,
  onLeft,
}: {
  rows: LogRow[]
  tz: string | null
  note: string
  /** This day's load failed: a fixed line with Retry (never the raw error). */
  loadFailed: boolean
  /** The last write on this day failed. */
  writeFailed: boolean
  onRetry: () => void
  /** The rows aren't this day's loaded data (loading or failed): no taps, no swipes, no +. */
  disabled: boolean
  onAdd: () => void
  onEdit: (e: FoodEntry) => void
  /** The SwipeRow has already slid out and collapsed. */
  onSwipeDelete: (e: FoodEntry) => void
  /** A `leaving` row finished collapsing. */
  onLeft: (e: FoodEntry) => void
}) {
  return (
    <div className="rounded-[22px] bg-[#1C1C1E] px-4 pb-1 pt-3.5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="m-0 text-xl font-bold leading-[25px] tracking-[-0.012em]">Food</h2>
        <button
          type="button"
          aria-label="Add food"
          onClick={onAdd}
          disabled={disabled}
          className="press disabled:opacity-40 -my-2.5 -mr-2 flex h-11 w-11 items-center justify-center"
        >
          <span className="flex h-[30px] w-[30px] items-center justify-center rounded-full bg-[rgba(48,209,88,.18)]">
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
              <path d="M8 2v12M2 8h12" stroke="#30D158" strokeWidth="2.4" strokeLinecap="round" />
            </svg>
          </span>
        </button>
      </div>
      {loadFailed && (
        <p className="mt-2 text-[13px] leading-[18px] text-[#FF453A]">
          Couldn’t load this day ·{' '}
          <button type="button" className="font-semibold underline" onClick={onRetry}>
            Retry
          </button>
        </p>
      )}
      {writeFailed && !loadFailed && (
        <p className="mt-2 text-[13px] leading-[18px] text-[#FF453A]">Couldn’t save that. Check your connection and try again.</p>
      )}
      <div className={`mt-1.5 ${disabled ? 'pointer-events-none' : ''}`} aria-disabled={disabled || undefined}>
        {rows.map(({ entry: e, key, fresh, leaving }, i) => (
          <motion.div
            key={key}
            className="overflow-hidden"
            initial={fresh ? { height: 0, opacity: 0 } : false}
            animate={leaving ? { height: 0, opacity: 0 } : { height: 'auto', opacity: 1 }}
            transition={leaving ? { ...SPRING, visualDuration: 0.3 } : { ...SPRING, visualDuration: 0.4 }}
            onAnimationComplete={() => leaving && onLeft(e)}
          >
            <div className={i > 0 ? 'border-t border-[rgba(84,84,88,.6)]' : undefined}>
              <SwipeRow onTap={() => onEdit(e)} onDelete={() => onSwipeDelete(e)}>
                <RowBody e={e} tz={tz} />
              </SwipeRow>
            </div>
          </motion.div>
        ))}
      </div>
      <div
        className="py-2.5 pb-3 text-[13px] leading-[18px] text-[rgba(235,235,245,.6)]"
        style={{ borderTop: rows.length ? '1px solid rgba(84,84,88,.6)' : undefined }}
      >
        {note}
      </div>
    </div>
  )
}
