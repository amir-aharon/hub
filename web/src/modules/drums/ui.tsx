// Drums building blocks in the nutrition redesign's look (the same Tailwind values as nutrition's Plan and sheets).
import type { ReactNode } from 'react'
import { CAT_COLOR, type Category } from './labels'

export const t2 = 'text-[13px] leading-[18px] text-[rgba(235,235,245,.6)]'
export const tile = 'rounded-[22px] bg-[#1C1C1E]'
/** A grouped list on the page. */
export const group = 'rounded-[22px] bg-[#1C1C1E] px-4'
/** A grouped list inside a sheet. */
export const sheetGroup = 'rounded-2xl bg-[rgba(120,120,128,.16)] px-3.5'
export const prow =
  'flex min-h-11 w-full items-center gap-2.5 border-t border-[rgba(84,84,88,.6)] py-2 text-left first:border-t-0'
export const sec =
  'mx-1 mb-1.5 mt-5 flex items-baseline justify-between text-[13px] font-semibold uppercase tracking-[.02em] text-[rgba(235,235,245,.6)]'
export const field =
  'h-11 w-full min-w-0 rounded-xl border-0 bg-[rgba(120,120,128,.24)] px-3 text-white outline-none placeholder:text-[rgba(235,235,245,.45)] focus:shadow-[inset_0_0_0_2px_#30D158]'
export const primary =
  'press h-[50px] w-full rounded-2xl bg-[#30D158] text-center text-[17px] font-semibold text-black disabled:bg-[rgba(120,120,128,.3)] disabled:text-[rgba(235,235,245,.45)]'
export const neutral =
  'press h-[50px] w-full rounded-2xl bg-[rgba(120,120,128,.24)] text-center text-[17px] font-semibold text-white disabled:opacity-40'
export const danger =
  'press h-[50px] w-full rounded-2xl bg-[rgba(255,69,58,.16)] text-center text-[17px] font-semibold text-[#FF453A] disabled:opacity-40'
/** A green text link (All 11, Skill, Cancel). */
export const link = 'press text-[15px] font-medium normal-case tracking-normal text-[#30D158]'
export const pill = 'press flex h-10 w-fit items-center rounded-full bg-[rgba(48,209,88,.18)] px-4 font-semibold text-[#30D158]'

/** Kicker over a large title, with an optional action on the right (the round ＋). */
export function PageHeader({ kicker, title, action, back }: { kicker: ReactNode; title: ReactNode; action?: ReactNode; back?: ReactNode }) {
  return (
    <div className="mb-2.5 flex items-end justify-between gap-2">
      <div className="min-w-0">
        {back}
        <div className="text-[13px] font-semibold uppercase leading-[18px] tracking-[.02em] text-[rgba(235,235,245,.6)]">{kicker}</div>
        <h1 className="m-0 mt-0.5 text-[34px] font-bold leading-[41px] tracking-[-0.022em]">{title}</h1>
      </div>
      {action && <div className="mb-1.5 shrink-0">{action}</div>}
    </div>
  )
}

export function PlusButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="press flex h-10 w-10 items-center justify-center rounded-full bg-[rgba(120,120,128,.28)] text-[22px] font-medium leading-none text-[#30D158]"
    >
      ＋
    </button>
  )
}

/** A category dot: filled, or a ring (hollow) for "not done" / "not active". */
export function Dot({ category, hollow = false }: { category: Category; hollow?: boolean }) {
  const c = CAT_COLOR[category]
  return (
    <span
      aria-hidden
      className="block h-2.5 w-2.5 shrink-0 rounded-full"
      style={hollow ? { boxShadow: `inset 0 0 0 2px ${c}` } : { background: c }}
    />
  )
}

export const Chev = () => (
  <span aria-hidden className="shrink-0 text-[20px] leading-none text-[rgba(235,235,245,.3)]">
    ›
  </span>
)

export const Check = ({ on }: { on: boolean }) => (
  <span aria-hidden className="w-3.5 shrink-0 text-right font-bold text-[#30D158]">
    {on ? '✓' : ''}
  </span>
)

/** A red error line, with Retry for failed loads. */
export function ErrorLine({ text, onRetry }: { text: string | null | undefined; onRetry?: () => void }) {
  if (!text) return null
  return (
    <p role="alert" className="mx-1 mt-2 text-[13px] leading-[18px] text-[#FF453A]">
      {text}
      {onRetry && (
        <>
          {' · '}
          <button type="button" className="underline" onClick={onRetry}>
            Retry
          </button>
        </>
      )}
    </p>
  )
}
