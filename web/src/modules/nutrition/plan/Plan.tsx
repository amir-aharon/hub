// Plan: targets, products, plan settings, account. A grouped list, iOS Settings style.
// On the phone each editor is a Sheet over the page. In the laptop's gear sheet (inSheet) the editor
// replaces the list in place, and Save or Back returns to the list.
import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { AccountSection } from '../../../app/Account'
import { core, supabase } from '../../../lib/supabase'
import { check, fetchLocalToday, refetchAll, useQuery, userId } from '../../../lib/query'
import { num } from '../../../lib/format'
import { Sheet, SwipeRow, useToast } from '../../../ui/motion'
import { useProducts } from '../queries'
import type { ProductRow } from '../queries'
import { fmt, longDate } from '../day/util'
import { setProductActive } from '../writes'
import { ProductEditor, SETTINGS, SettingEditor, TARGETS, TOL_DEFAULT, TargetEditor, t2 } from './PlanSheets'
import type { SettingId, TargetDef } from './PlanSheets'

type Editing =
  | { kind: 'target'; def: TargetDef }
  | { kind: 'setting'; id: SettingId }
  | { kind: 'product'; product: ProductRow | null }
  | { kind: 'account' }

type PlanData = { today: string; targets: Record<string, number | null>; settings: Record<string, string | null> }

function usePlanData() {
  return useQuery<PlanData>(async () => {
    const [today, uid] = await Promise.all([fetchLocalToday(), userId()])
    const targets: Record<string, number | null> = {}
    await Promise.all(
      TARGETS.map(async (t) => {
        targets[t.key] = num(check(await core().rpc('target_at', { p_user: uid, p_key: t.key, p_day: today })))
      }),
    )
    const rows = check(await core().from('settings').select('key, value').in('key', SETTINGS.map((s) => s.id))) as { key: string; value: string }[] | null
    const settings: Record<string, string | null> = {}
    for (const r of rows ?? []) settings[r.key] = r.value || null
    return { today, targets, settings }
  })
}

const sec = 'mx-1 mb-1.5 mt-5 text-[13px] font-semibold uppercase tracking-[.02em] text-[rgba(235,235,245,.6)]'
const group = 'rounded-2xl bg-[#1C1C1E] px-3.5'
const rowBase = 'flex min-h-11 w-full items-center gap-2.5 border-t border-[rgba(84,84,88,.6)] py-2 text-left first:border-t-0'
/** Tappable rows add the press feedback; presentational ones use rowBase alone. */
const prow = `press ${rowBase}`
const NotSet = () => <span className="text-[#FF9F0A]">Not set</span>
const Chev = () => <span aria-hidden className="text-[17px] text-[rgba(235,235,245,.3)]">›</span>

/** A tappable row; without onClick it is presentational (SwipeRow supplies the tap). */
function Row({ label, value, onClick, dim }: { label: ReactNode; value?: ReactNode; onClick?: () => void; dim?: boolean }) {
  const body = (
    <>
      <span className="flex-1">{label}</span>
      {value !== undefined && <span className={`${t2} tabular-nums`}>{value}</span>}
      <Chev />
    </>
  )
  const style = dim ? { opacity: 0.45 } : undefined
  return onClick ? (
    <button type="button" className={prow} style={style} onClick={onClick}>
      {body}
    </button>
  ) : (
    <div className={rowBase} style={style}>
      {body}
    </div>
  )
}

function LoadError({ text, onRetry }: { text: string; onRetry: () => void }) {
  return (
    <p className={`${t2} mx-1 mt-2 !text-[#FF453A]`} role="alert">
      {text} ·{' '}
      <button type="button" className="underline" onClick={onRetry}>
        Retry
      </button>
    </p>
  )
}

const cutDate = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${longDate(iso).split(', ')[1]}, ${iso.slice(0, 4)}` : iso)

export function PlanList({ inSheet = false, onDone }: { inSheet?: boolean; onDone?: () => void }) {
  const plan = usePlanData()
  const products = useProducts()
  const toast = useToast()
  const [ed, setEd] = useState<Editing | null>(null)
  // The phone sheet keeps its last content while it slides away.
  const last = useRef<Editing | null>(null)
  if (ed) last.current = ed

  const d = plan.data
  const loaded = d !== null
  const close = () => setEd(null)
  const saved = () => {
    refetchAll()
    close()
  }

  const target = (t: TargetDef) => {
    const v = d?.targets[t.key] ?? null
    if (v === null && t.id === 'tol') return t.show(TOL_DEFAULT)
    return v === null ? <NotSet /> : t.show(v)
  }

  const toggle = async (p: ProductRow) => {
    const flip = async (active: boolean): Promise<boolean> => {
      try {
        await setProductActive(p.id, active)
        refetchAll()
        return true
      } catch {
        toast.show('Couldn’t save. Check your connection and try again.')
        return false
      }
    }
    if (await flip(!p.active)) toast.show(p.active ? `${p.name} hidden` : `${p.name} shown`, () => void flip(p.active))
  }

  const signOut = async () => {
    const { error } = await supabase.auth.signOut()
    if (error) toast.show('Couldn’t sign out. Try again.')
  }

  const editor = (e: Editing | null): ReactNode => {
    if (!e) return null
    switch (e.kind) {
      case 'target':
        return <TargetEditor key={e.def.id} def={e.def} current={d?.targets[e.def.key] ?? (e.def.id === 'tol' ? TOL_DEFAULT : null)} today={d?.today ?? null} onSaved={saved} />
      case 'setting':
        return <SettingEditor key={e.id} id={e.id} current={d?.settings[e.id] ?? null} onSaved={saved} />
      case 'product':
        return <ProductEditor key={e.product?.id ?? 'new'} product={e.product} onSaved={saved} />
      case 'account':
        return <AccountSection />
    }
  }

  if (inSheet && ed) {
    return (
      <div>
        <button type="button" className="press mt-1 text-[17px] font-medium text-[#30D158]" onClick={close}>
          ‹ Plan
        </button>
        {editor(ed)}
      </div>
    )
  }

  const list = (
    <div>
      {inSheet && (
        <div className="mt-3 flex items-center justify-between">
          <h2 className="m-0 text-[22px] font-bold leading-7">Plan</h2>
          {onDone && (
            <button type="button" className="press text-[17px] font-semibold text-[#30D158]" onClick={onDone}>
              Done
            </button>
          )}
        </div>
      )}
      {plan.error && <LoadError text="Couldn’t load" onRetry={plan.reload} />}
      <div className={sec}>Targets</div>
      <div className={group}>
        {TARGETS.map((t) => (
          <Row key={t.id} label={t.label} value={loaded ? target(t) : ''} onClick={() => setEd({ kind: 'target', def: t })} />
        ))}
      </div>
      <div className={`${t2} mx-1 mt-1.5`}>A change applies from today. Past days keep the targets they had.</div>

      <div className={sec}>Products</div>
      {products.error && <LoadError text="Couldn’t load products" onRetry={products.reload} />}
      <div className="overflow-hidden rounded-2xl bg-[#1C1C1E]">
        {(products.data ?? []).map((p, i) => (
          <SwipeRow key={p.id} collapse={false} label={p.active ? 'Hide' : 'Show'} neutral onTap={() => setEd({ kind: 'product', product: p })} onDelete={() => toggle(p)}>
            {i > 0 && <div className="mx-3.5 border-t border-[rgba(84,84,88,.6)]" />}
            <div className="px-3.5">
              <Row
                dim={!p.active}
                label={`${p.name}${p.active ? '' : ' · hidden'}`}
                value={`${fmt(num(p.kcal_per_serving) ?? 0)} kcal · ${fmt(num(p.protein_g_per_serving) ?? 0)} g`}
              />
            </div>
          </SwipeRow>
        ))}
        {(products.data ?? []).length > 0 && <div className="mx-3.5 border-t border-[rgba(84,84,88,.6)]" />}
        <div className="px-3.5">
          <button type="button" className={prow} onClick={() => setEd({ kind: 'product', product: null })}>
            <span className="text-[#30D158]">Add product</span>
          </button>
        </div>
      </div>

      <div className={sec}>Plan settings</div>
      <div className={group}>
        {SETTINGS.map((s) => {
          const v = d?.settings[s.id] ?? null
          return (
            <Row
              key={s.id}
              label={s.label}
              value={loaded ? (v === null ? <NotSet /> : s.id === 'cut_start_date' ? cutDate(v) : v) : ''}
              onClick={() => setEd({ kind: 'setting', id: s.id })}
            />
          )
        })}
      </div>

      <div className={`${group} mt-5`}>
        <Row label="Account" onClick={() => setEd({ kind: 'account' })} />
        <button type="button" className={prow} onClick={signOut}>
          <span className="text-[#FF453A]">Sign out</span>
        </button>
      </div>
      <div className="h-3" />
    </div>
  )

  if (inSheet) return list
  const shown = ed ?? last.current
  return (
    <>
      {list}
      <Sheet open={!!ed} onClose={close}>
        {editor(shown)}
      </Sheet>
    </>
  )
}

export default function Plan() {
  return (
    <div>
      <h1 className="mb-1 text-[34px] font-bold leading-10 tracking-[-0.02em]">Plan</h1>
      <PlanList />
    </div>
  )
}
