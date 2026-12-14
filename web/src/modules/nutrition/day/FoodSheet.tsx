// The food sheet: add (product steppers + "Or describe a meal") or edit one entry.
// It only gathers and validates input; DayView does the writes.
import { useState } from 'react'
import type { ReactNode } from 'react'
import { Sheet } from '../../../ui/motion'
import { num } from '../../../lib/format'
import type { FoodEntry, ProductRow } from '../queries'
import { parseMealInput } from '../writes'
import type { MealValue } from '../writes'
import { clock, entryNums, productName, shortDay } from './util'

export type SheetMode = { kind: 'add' } | { kind: 'edit'; entry: FoodEntry }

export type AddItems = { products: { product: ProductRow; count: number }[]; meal: MealValue | null }
/** Resolves true when the write landed (the sheet may close), false when it failed. */
export type AddResult = Promise<boolean>

const field =
  'h-11 w-full min-w-0 rounded-xl border-0 bg-[rgba(120,120,128,.24)] px-3 text-white outline-none placeholder:text-[rgba(235,235,245,.45)] focus:shadow-[inset_0_0_0_2px_#30D158]'
const primary =
  'press mt-4 h-[50px] w-full rounded-2xl bg-[#30D158] text-center text-[17px] font-semibold text-black disabled:bg-[rgba(120,120,128,.3)] disabled:text-[rgba(235,235,245,.45)]'
const danger = 'press mt-2 h-[50px] w-full rounded-2xl bg-[rgba(255,69,58,.16)] text-center text-[17px] font-semibold text-[#FF453A]'
const sec = 'mx-1 mb-1.5 mt-4 flex items-baseline justify-between text-[13px] font-semibold uppercase tracking-[.02em] text-[rgba(235,235,245,.6)]'
const group = 'rounded-2xl bg-[rgba(120,120,128,.16)] px-3.5'
const prow = 'flex min-h-11 w-full items-center gap-2.5 border-t border-[rgba(84,84,88,.6)] py-2 first:border-t-0'
const t2 = 'text-[13px] leading-[18px] text-[rgba(235,235,245,.6)]'

function Stepper({ value, min, onChange, label }: { value: number; min: number; onChange: (n: number) => void; label: string }) {
  return (
    <div className="flex items-center gap-0.5 rounded-[10px] bg-[rgba(120,120,128,.24)]">
      <button type="button" aria-label={`One less ${label}`} disabled={value <= min} className="h-9 w-10 text-center text-xl font-medium disabled:opacity-40" onClick={() => onChange(Math.max(min, value - 1))}>
        −
      </button>
      <b className="min-w-[18px] text-center tabular-nums" aria-live="polite">
        {value}
      </b>
      <button type="button" aria-label={`One more ${label}`} className="h-9 w-10 text-center text-xl font-medium" onClick={() => onChange(value + 1)}>
        +
      </button>
    </div>
  )
}

type Draft = { text: string; lo: string; hi: string; protein: string }

function MealFields({ draft, set }: { draft: Draft; set: (d: Draft) => void }) {
  return (
    <>
      <input className={field} placeholder="e.g. schnitzel, rice, salad" aria-label="What did you eat?" value={draft.text} onChange={(e) => set({ ...draft, text: e.target.value })} />
      <div className="mt-2 grid grid-cols-3 gap-2">
        <input className={field} inputMode="decimal" placeholder="kcal from" aria-label="kcal from" value={draft.lo} onChange={(e) => set({ ...draft, lo: e.target.value })} />
        <input className={field} inputMode="decimal" placeholder="to" aria-label="kcal to" value={draft.hi} onChange={(e) => set({ ...draft, hi: e.target.value })} />
        <input className={field} inputMode="decimal" placeholder="protein g" aria-label="protein grams" value={draft.protein} onChange={(e) => set({ ...draft, protein: e.target.value })} />
      </div>
      <div className={`${t2} mx-1 mt-2`}>
        Not sure of the numbers? Leave them empty. It counts as nothing until Claude estimates it on your next chat.
      </div>
    </>
  )
}

function Header({ title, sub, right }: { title: string; sub?: ReactNode; right?: ReactNode }) {
  return (
    <div className="mt-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="m-0 text-[22px] font-bold leading-7 tracking-[-0.012em]">{title}</h2>
        {right}
      </div>
      {sub && <div className={t2}>{sub}</div>}
    </div>
  )
}

const Err = ({ text }: { text: string | null }) => (text ? <p className={`${t2} mx-1 mt-3 !text-[#FF453A]`} role="alert">{text}</p> : null)

function AddBody({
  date,
  past,
  tz,
  products,
  onAdd,
  onEditProducts,
}: {
  date: string
  past: boolean
  tz: string | null
  products: ProductRow[]
  onAdd: (items: AddItems) => AddResult
  onEditProducts: () => void
}) {
  const active = products.filter((p) => p.active)
  const [counts, setCounts] = useState<Record<number, number>>({})
  const [draft, setDraft] = useState<Draft>({ text: '', lo: '', hi: '', protein: '' })
  const [error, setError] = useState<string | null>(null)
  const [now] = useState(() => clock(new Date(), tz))
  const n = Object.values(counts).reduce((a, b) => a + b, 0) + (draft.text.trim() ? 1 : 0)

  const [busy, setBusy] = useState(false)
  const submit = async () => {
    if (busy) return
    let meal: MealValue | null = null
    if (draft.text.trim() || draft.lo.trim() || draft.hi.trim() || draft.protein.trim()) {
      const r = parseMealInput(draft)
      if (!r.ok) return setError(r.error)
      meal = r.value
    }
    setBusy(true)
    const ok = await onAdd({ products: active.filter((p) => (counts[p.id] ?? 0) > 0).map((p) => ({ product: p, count: counts[p.id] })), meal })
    setBusy(false)
    if (!ok) setError('Couldn’t add. Check your connection and try again. What you typed is kept.')
  }

  return (
    <>
      <Header title="Add food" right={<span className={t2}>{past ? `${shortDay(date)} · added later` : now}</span>} />
      <div className={sec}>
        Your products
        <button type="button" className="text-[15px] font-medium normal-case tracking-normal text-[#30D158]" onClick={onEditProducts}>
          Edit
        </button>
      </div>
      <div className={group}>
        {active.length === 0 && <div className={`${prow} ${t2}`}>No products yet. Add them in Plan.</div>}
        {active.map((p) => (
          <div key={p.id} className={prow}>
            <div className="flex-1">
              <div>{p.name}</div>
              <div className={t2}>
                {Math.round(num(p.kcal_per_serving) ?? 0)} kcal · {Math.round(num(p.protein_g_per_serving) ?? 0)} g protein
              </div>
            </div>
            <Stepper label={p.name} min={0} value={counts[p.id] ?? 0} onChange={(v) => setCounts({ ...counts, [p.id]: v })} />
          </div>
        ))}
      </div>
      <div className={sec}>Or describe a meal</div>
      <MealFields
        draft={draft}
        set={(d) => {
          setDraft(d)
          setError(null)
        }}
      />
      <Err text={error} />
      <button type="button" className={primary} disabled={n === 0 || busy} onClick={() => void submit()}>
        {n === 0 ? 'Add' : n === 1 ? 'Add 1 item' : `Add ${n} items`}
      </button>
    </>
  )
}

function EditProductBody({
  entry,
  name,
  tz,
  onSave,
  onDelete,
}: {
  entry: FoodEntry
  name: string
  tz: string | null
  onSave: (count: number) => void
  onDelete: () => void
}) {
  // The real serving count (it may be fractional, like 1.5): never rounded, never changed unless stepped.
  const sv = num(entry.servings)
  const start = sv !== null && sv > 0 ? sv : 1
  const [count, setCount] = useState(start)
  const per = entryNums(entry)
  const kcal = Math.round(per.lo / start)
  const p = Math.round(per.protein / start)
  return (
    <>
      <Header title={name} sub={`${clock(entry.logged_at, tz)} · ${kcal} kcal · ${p} g each`} />
      <div className={`${group} mt-4`}>
        <div className={`${prow} py-2.5`}>
          <div className="flex-1">How many</div>
          <Stepper label="serving" min={Math.min(1, start)} value={count} onChange={setCount} />
        </div>
      </div>
      <button type="button" className={primary} onClick={() => onSave(count)}>
        Save
      </button>
      <button type="button" className={danger} onClick={onDelete}>
        Delete
      </button>
    </>
  )
}

function EditMealBody({
  entry,
  tz,
  onSave,
  onDelete,
}: {
  entry: FoodEntry
  tz: string | null
  onSave: (meal: MealValue) => void
  onDelete: () => void
}) {
  const n = entryNums(entry)
  const s = (v: number) => String(Math.round(v * 10) / 10)
  const [draft, setDraft] = useState<Draft>({
    text: entry.description,
    lo: n.pending ? '' : s(n.lo),
    hi: n.pending ? '' : s(n.hi),
    protein: n.pending ? '' : s(n.protein),
  })
  const [error, setError] = useState<string | null>(null)
  const submit = () => {
    const r = parseMealInput(draft)
    if (!r.ok) return setError(r.error)
    // An estimate can't go back to "to estimate": its numbers stay unless replaced.
    if (!('lo' in r.value) && !n.pending) return setError('Enter kcal, or delete the meal.')
    onSave(r.value)
  }
  return (
    <>
      <Header title={n.pending ? 'Meal to estimate' : 'Edit meal'} sub={clock(entry.logged_at, tz)} />
      <div className="h-3.5" />
      <MealFields
        draft={draft}
        set={(d) => {
          setDraft(d)
          setError(null)
        }}
      />
      <Err text={error} />
      <button type="button" className={primary} disabled={!draft.text.trim()} onClick={submit}>
        Save
      </button>
      <button type="button" className={danger} onClick={onDelete}>
        Delete
      </button>
    </>
  )
}

/** The product's current name, or the entry's description without its "N × ". */
export function entryProductName(e: FoodEntry, products: ProductRow[]): string {
  return products.find((p) => p.id === e.product_id)?.name ?? productName(e.description)
}

export function FoodSheet({
  open,
  mode,
  instance,
  date,
  past,
  tz,
  products,
  onClose,
  onAdd,
  onSaveProduct,
  onSaveMeal,
  onDelete,
  onEditProducts,
}: {
  open: boolean
  mode: SheetMode
  /** Bumped on every open so the draft starts fresh. */
  instance: number
  date: string
  past: boolean
  tz: string | null
  products: ProductRow[]
  onClose: () => void
  onAdd: (items: AddItems) => AddResult
  onSaveProduct: (e: FoodEntry, count: number) => void
  onSaveMeal: (e: FoodEntry, meal: MealValue) => void
  onDelete: (e: FoodEntry) => void
  onEditProducts: () => void
}) {
  let body: ReactNode
  if (mode.kind === 'add') {
    body = <AddBody key={instance} date={date} past={past} tz={tz} products={products} onAdd={onAdd} onEditProducts={onEditProducts} />
  } else if (mode.entry.kind === 'product') {
    const e = mode.entry
    body = <EditProductBody key={instance} entry={e} name={entryProductName(e, products)} tz={tz} onSave={(c) => onSaveProduct(e, c)} onDelete={() => onDelete(e)} />
  } else {
    const e = mode.entry
    body = <EditMealBody key={instance} entry={e} tz={tz} onSave={(m) => onSaveMeal(e, m)} onDelete={() => onDelete(e)} />
  }
  return (
    <Sheet open={open} onClose={onClose}>
      {body}
    </Sheet>
  )
}
