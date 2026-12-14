// The day's double ring: outer = kcal against the budget (solid = low ends, pale = up to
// the high ends), inner = protein against the target. Tap switches the centre reading.
import { ArcRing } from '../../../ui/motion'
import type { DayTotals } from '../useDay'
import { CYAN, GREEN, ORANGE, fmt } from './util'

export type RingMode = 'kcal' | 'protein'

const SIZE = 230
// The demo draws r 108 / 80, stroke 24 in a 250 box shown at 230 px.
const K = SIZE / 250
const OUTER = 108 * K
const INNER = 80 * K
const STROKE = 24 * K

/** Centre value and label, worded exactly as the spec and demo. */
export function ringReading(
  t: DayTotals | null,
  budget: number | null,
  proteinTarget: number | null,
  past: boolean,
  mode: RingMode,
): { value: string; label: string } {
  if (!t) return { value: '–', label: budget === null ? 'kcal eaten' : past ? 'kcal under budget' : 'kcal left' }
  const pm = Math.round((t.hi - t.lo) / 2)
  const plus = pm ? ` · ±${pm}` : ''
  if (mode === 'protein' && proteinTarget !== null) {
    const p = Math.round(t.protein)
    return {
      value: `${Math.max(0, Math.round(proteinTarget - p))} g`,
      label: p >= proteinTarget ? 'protein target hit' : past ? 'protein short' : 'protein to go',
    }
  }
  if (budget === null) return { value: fmt(t.mid), label: `kcal eaten${plus}` }
  const left = Math.round(budget - t.mid)
  return { value: fmt(Math.abs(left)), label: (left < 0 ? 'kcal over' : past ? 'kcal under budget' : 'kcal left') + plus }
}

/** The ring's hole is ~125 px: a long label puts its "±N" on a second line. */
function Label({ text }: { text: string }) {
  const [main, pm] = text.split(' · ')
  // "kcal under budget" / "protein target hit" only just fit the hole at 14 px.
  const cls = `${main.length > 14 ? 'text-[13px]' : 'text-sm'} text-[rgba(235,235,245,.6)]`
  if (!pm || text.length <= 18) return <span className={cls}>{text}</span>
  return (
    <span className={`${cls} leading-[18px]`}>
      {main}
      <br />
      {pm}
    </span>
  )
}

export function BudgetRing({
  totals,
  budget,
  proteinTarget,
  past,
  mode,
  onToggle,
}: {
  totals: DayTotals | null
  budget: number | null
  proteinTarget: number | null
  past: boolean
  mode: RingMode
  onToggle: () => void
}) {
  const B = budget ?? 2500
  const lo = totals ? totals.lo / B : 0
  const hi = totals ? totals.hi / B : 0
  const p = totals && proteinTarget ? totals.protein / proteinTarget : 0
  const over = budget !== null && totals !== null && totals.mid > budget
  // Over budget reads orange (surplus colour); shape stays the same.
  const kc = over ? ORANGE : GREEN
  const kcPale = over ? 'rgba(255,159,10,.45)' : 'rgba(48,209,88,.45)'
  const track = budget === null ? 'rgba(120,120,128,.2)' : over ? 'rgba(255,159,10,.18)' : 'rgba(48,209,88,.18)'
  const { value, label } = ringReading(totals, budget, proteinTarget, past, mode)
  const ring = 'absolute inset-0'

  return (
    <button
      type="button"
      onClick={() => proteinTarget !== null && onToggle()}
      className="press relative rounded-full"
      style={{ width: SIZE, height: SIZE }}
      aria-label={`${value} ${label}. ${proteinTarget !== null ? 'Tap to switch the reading.' : ''}`}
    >
      <ArcRing className={ring} size={SIZE} radius={OUTER} stroke={STROKE} value={hi} color={kcPale} trackColor={track} />
      <ArcRing className={ring} size={SIZE} radius={OUTER} stroke={STROKE} value={lo} color={kc} trackColor="transparent" />
      {proteinTarget !== null && (
        <ArcRing className={ring} size={SIZE} radius={INNER} stroke={STROKE} value={p} color={CYAN} trackColor="rgba(100,210,255,.18)" />
      )}
      <span className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-[46px] font-semibold leading-[50px] tracking-[-0.04em] tabular-nums">{value}</span>
        <Label text={label} />
      </span>
    </button>
  )
}
