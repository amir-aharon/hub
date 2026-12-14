import { motion } from 'motion/react'
import { SPRING } from './springs'

export type SegmentedOption<T extends string | number> = { value: T; label: string }

/** An iOS segmented control; the thumb slides on a spring. A value matching no option hides the thumb (nothing chosen yet). */
export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
}: {
  options: readonly SegmentedOption<T>[]
  value: T
  onChange: (value: T) => void
}) {
  const n = Math.max(1, options.length)
  const found = options.findIndex((o) => o.value === value)
  const index = Math.max(0, found)
  return (
    <div
      className="relative grid h-9 rounded-[10px] bg-[rgba(120,120,128,.24)] p-0.5"
      style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}
    >
      <motion.div
        aria-hidden
        className="absolute bottom-0.5 left-0.5 top-0.5 rounded-lg bg-[#636366] shadow-[0_2px_6px_rgba(0,0,0,.3)]"
        style={{ width: `calc((100% - 4px) / ${n})` }}
        initial={false}
        animate={{ x: `${index * 100}%`, opacity: found < 0 ? 0 : 1 }}
        transition={SPRING}
      />
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          aria-pressed={o.value === value}
          className="relative min-h-8 text-center text-[13px] font-semibold"
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
