// Plan editors: one target, one setting, one product. Each validates, writes, then calls onSaved.
// Where they show (a Sheet on the phone, in place inside the laptop's gear sheet) is Plan.tsx's call.
import { useState } from 'react'
import type { ReactNode } from 'react'
import { useToast } from '../../../ui/motion'
import { num } from '../../../lib/format'
import { saveProduct, setProductActive, setSetting, setTarget } from '../writes'
import type { ProductRow } from '../queries'
import { shortDay } from '../day/util'

export const field =
  'h-11 w-full min-w-0 rounded-xl border-0 bg-[rgba(120,120,128,.24)] px-3 text-white outline-none placeholder:text-[rgba(235,235,245,.45)] focus:shadow-[inset_0_0_0_2px_#30D158]'
const primary =
  'press mt-3 h-[50px] w-full rounded-2xl bg-[#30D158] text-center text-[17px] font-semibold text-black disabled:bg-[rgba(120,120,128,.3)] disabled:text-[rgba(235,235,245,.45)]'
const neutral = 'press mt-2 h-[50px] w-full rounded-2xl bg-[rgba(120,120,128,.24)] text-center text-[17px] font-semibold text-white'
export const t2 = 'text-[13px] leading-[18px] text-[rgba(235,235,245,.6)]'
const flabel = 'mx-1 mb-1 mt-3 block text-[13px] font-semibold uppercase tracking-[.02em] text-[rgba(235,235,245,.6)]'

export const SAVE_FAILED = 'Couldn’t save. Check your connection and try again.'

export type TargetDef = { id: string; key: string; label: string; unit: string; min: number; max: number; help?: string; show: (v: number) => string }

const trim = (v: number) => String(Number(v.toFixed(3)))
export const TARGETS: TargetDef[] = [
  { id: 'goal', key: 'goal_weight_kg', label: 'Goal weight', unit: 'kg', min: 40, max: 200, show: (v) => `${trim(v)} kg` },
  { id: 'rate', key: 'target_rate_kg_per_week', label: 'Rate', unit: 'kg / week', min: 0.1, max: 1.5, show: (v) => `${trim(v)} kg/wk` },
  { id: 'budget', key: 'kcal_budget_daily', label: 'Daily budget', unit: 'kcal', min: 1000, max: 5000, show: (v) => `${Math.round(v).toLocaleString('en-US')} kcal` },
  { id: 'protein', key: 'protein_g_daily', label: 'Protein', unit: 'g', min: 30, max: 400, show: (v) => `${trim(v)} g` },
  {
    id: 'tol',
    key: 'pace_tolerance_kg_per_week',
    label: 'Pace tolerance',
    unit: 'kg / week, either way',
    min: 0.05,
    max: 1,
    show: (v) => `±${trim(v)} kg/wk`,
    help: 'How far the weekly rate can drift from the plan, faster or slower, before Progress turns orange and suggests a budget change. It has to stay off for 2 weeks in a row.',
  },
]
export const TOL_DEFAULT = 0.25

function Header({ title, sub }: { title: string; sub?: ReactNode }) {
  return (
    <div className="mt-3">
      <h2 className="m-0 text-[22px] font-bold leading-7 tracking-[-0.012em]">{title}</h2>
      {sub && <div className={t2}>{sub}</div>}
    </div>
  )
}

const Msg = ({ text }: { text: string | null }) => (text ? <p className={`${t2} mx-1 mt-2 !text-[#FF453A]`} role="alert">{text}</p> : null)

function useSave(onSaved: () => void) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  return {
    busy,
    run: async (fn: () => Promise<void>, ok?: string) => {
      if (busy) return
      setBusy(true)
      try {
        await fn()
        if (ok) toast.show(ok)
        onSaved()
      } catch {
        toast.show(SAVE_FAILED)
      } finally {
        setBusy(false)
      }
    },
  }
}

/** Plain decimal text to a number; null when empty or not a number. */
const parse = (s: string) => (s.trim() === '' ? null : num(s.trim().replace(',', '.')))

export function TargetEditor({ def, current, today, onSaved }: { def: TargetDef; current: number | null; today: string | null; onSaved: () => void }) {
  const [text, setText] = useState(current === null ? '' : trim(current))
  const { busy, run } = useSave(onSaved)
  const v = parse(text)
  const range = `Use a number from ${def.min} to ${def.max}.`
  const bad = text.trim() !== '' && !(v !== null && v >= def.min && v <= def.max)
  const valid = v !== null && v >= def.min && v <= def.max
  return (
    <>
      <Header title={def.label} sub={today ? `Applies from today, ${shortDay(today)}` : 'Applies from today'} />
      <label className={flabel} htmlFor="plan-target">{def.unit}</label>
      <input id="plan-target" className={field} inputMode="decimal" autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} />
      {def.help && <div className={`${t2} mx-1 mt-2`}>{def.help}</div>}
      <Msg text={bad ? range : null} />
      <button type="button" className={primary} disabled={!valid || busy} onClick={() => run(() => setTarget(def.key, v as number))}>
        Save
      </button>
    </>
  )
}

export type SettingId = 'cut_start_date' | 'timezone'

export const SETTINGS: { id: SettingId; label: string; sub: string }[] = [
  { id: 'cut_start_date', label: 'Cut start date', sub: 'The goal ring fills from your 7-day average on this day.' },
  { id: 'timezone', label: 'Timezone', sub: 'Every “day” in the app is a day in this timezone.' },
]

const validTz = (s: string) => {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: s })
    return true
  } catch {
    return false
  }
}
const validDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`))

export function SettingEditor({ id, current, onSaved }: { id: SettingId; current: string | null; onSaved: () => void }) {
  const meta = SETTINGS.find((s) => s.id === id)!
  const [text, setText] = useState(current ?? '')
  const { busy, run } = useSave(onSaved)
  const value = text.trim()
  const valid = id === 'cut_start_date' ? validDate(value) : value !== '' && validTz(value)
  const bad = value !== '' && !valid
  return (
    <>
      <Header title={meta.label} sub={meta.sub} />
      <input
        className={`${field} mt-3.5`}
        aria-label={meta.label}
        type={id === 'cut_start_date' ? 'date' : 'text'}
        placeholder={id === 'timezone' ? 'e.g. Asia/Jerusalem' : undefined}
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <Msg text={bad ? (id === 'timezone' ? 'Use a timezone name like Asia/Jerusalem.' : 'Pick a date.') : null} />
      <button type="button" className={primary} disabled={!valid || busy} onClick={() => run(() => setSetting(id, value))}>
        Save
      </button>
    </>
  )
}

export function ProductEditor({ product, onSaved }: { product: ProductRow | null; onSaved: () => void }) {
  const [name, setName] = useState(product?.name ?? '')
  const [aliases, setAliases] = useState((product?.aliases ?? []).join(', '))
  const [kcal, setKcal] = useState(product ? trim(num(product.kcal_per_serving) ?? 0) : '')
  const [protein, setProtein] = useState(product ? trim(num(product.protein_g_per_serving) ?? 0) : '')
  const [active, setActive] = useState(product?.active ?? true)
  const { busy, run } = useSave(onSaved)
  const k = parse(kcal)
  const p = parse(protein)
  const valid = name.trim() !== '' && k !== null && k >= 0 && p !== null && p >= 0
  const touched = name !== '' || kcal !== '' || protein !== ''
  return (
    <>
      <Header title={product ? 'Edit product' : 'New product'} sub="Exact nutrition, per serving" />
      <label className={flabel} htmlFor="plan-pname">Name</label>
      <input id="plan-pname" className={field} value={name} onChange={(e) => setName(e.target.value)} />
      <label className={flabel} htmlFor="plan-palias">Other names Claude should match (comma-separated)</label>
      <input id="plan-palias" className={field} autoCapitalize="off" value={aliases} onChange={(e) => setAliases(e.target.value)} />
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className={flabel} htmlFor="plan-pkcal">kcal</label>
          <input id="plan-pkcal" className={field} inputMode="decimal" value={kcal} onChange={(e) => setKcal(e.target.value)} />
        </div>
        <div>
          <label className={flabel} htmlFor="plan-pprot">protein g</label>
          <input id="plan-pprot" className={field} inputMode="decimal" value={protein} onChange={(e) => setProtein(e.target.value)} />
        </div>
      </div>
      <Msg text={touched && !valid ? 'Name, kcal and protein are required (0 or more).' : null} />
      <button
        type="button"
        className={primary}
        disabled={!valid || busy}
        onClick={() =>
          run(async () => {
            await saveProduct({
              id: product?.id,
              name,
              aliases: aliases.split(',').map((a) => a.trim()).filter(Boolean),
              kcal_per_serving: k as number,
              protein_g_per_serving: p as number,
            })
            if (product && active !== product.active) await setProductActive(product.id, active)
          })
        }
      >
        Save
      </button>
      {product && (
        <>
          <button type="button" className={neutral} disabled={busy} onClick={() => setActive(!active)}>
            {active ? 'Hide product' : 'Show product'}
          </button>
          <div className={`${t2} mx-1 mt-2 text-center`}>
            {active !== product.active ? `Will be ${active ? 'shown' : 'hidden'} when you save. ` : ''}Hidden products stay on past days.
          </div>
        </>
      )}
    </>
  )
}
