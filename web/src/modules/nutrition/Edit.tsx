// Corrective editing. Writes go straight to the tables under RLS; user_id is never sent
// (it defaults to auth.uid()). "Today" is core.local_today, never the browser clock.
import { useState, type FormEvent, type ReactNode } from 'react'
import { core, nutrition, supabase } from '../../lib/supabase'
import { Badge, Button, Card, Empty, ErrorNote, Input, Loading } from '../../ui'
import type { Tone } from '../../ui'
import { addDays, formatDayStatus, int, kg, num, shortDate, weekdayShort } from '../../lib/format'
import { AccountSection } from '../../app/Account'
import { check, fetchLocalToday, useQuery, type DailySummaryRow, type Status } from './queries'

const STATUSES: Status[] = ['deficit', 'even', 'surplus']
const statusTone: Record<Status, Tone> = { deficit: 'ok', even: 'default', surplus: 'bad' }

export default function Edit() {
  const today = useQuery(fetchLocalToday)

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold text-zinc-50">Edit</h1>
      <ErrorNote error={today.error} />
      {today.loading && !today.data ? (
        <Loading />
      ) : today.data ? (
        <>
          <DaysSection today={today.data} />
          <FoodSection today={today.data} />
          <ProductsSection />
          <TargetsSection today={today.data} />
          <SettingsSection />
        </>
      ) : null}
      <AccountSection />
      <div className="pt-2 text-center">
        <Button variant="ghost" size="sm" onClick={() => supabase.auth.signOut()}>
          Sign out
        </Button>
      </div>
    </div>
  )
}

/** Run a write, surface its error, then reload. */
function useAction(reload: () => void) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function run(fn: () => Promise<{ error: { message: string } | null }>) {
    setBusy(true)
    setError(null)
    try {
      const { error } = await fn()
      if (error) setError(error.message)
      else reload()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
    return true
  }
  return { busy, error, run, setError }
}

// ---------------------------------------------------------------- Days

function DaysSection({ today }: { today: string }) {
  const from = addDays(today, -13)
  const q = useQuery(async () => {
    const rows = check(await nutrition().from('daily_summary').select('*').gte('day', from).lte('day', today)) as
      DailySummaryRow[] | null
    return new Map((rows ?? []).map((r) => [r.day, r]))
  }, [today])
  const act = useAction(q.reload)

  const days = Array.from({ length: 14 }, (_, i) => addDays(today, -i))

  const setTag = (day: string, status: Status) =>
    act.run(async () => nutrition().from('day_tags').upsert({ day, status }, { onConflict: 'user_id,day' }))
  const clearTag = (day: string) => act.run(async () => nutrition().from('day_tags').delete().eq('day', day))

  return (
    <Card title="Days · last 14">
      <ErrorNote error={q.error ?? act.error} />
      {q.loading && !q.data ? (
        <Loading />
      ) : (
        <ul className="divide-y divide-zinc-800">
          {days.map((day) => {
            const r = q.data?.get(day) ?? null
            const tag = r?.tag_status ?? null
            return (
              <li key={day} className="py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm text-zinc-100">
                      {weekdayShort(day)} {shortDate(day)}
                      {day === today && <span className="ml-1.5 text-xs text-zinc-500">today</span>}
                    </div>
                    <div className="text-xs text-zinc-500 tabular-nums">
                      {r && num(r.kcal_mid) !== null && num(r.kcal_mid)! > 0
                        ? `~${int(r.kcal_mid)} kcal · P ${int(r.protein_g)}g`
                        : 'nothing logged'}
                      {r?.provisional_status && ` · calc ${formatDayStatus(r.provisional_status, false)}`}
                    </div>
                  </div>
                  {r?.status && <Badge tone={statusTone[r.status]}>{formatDayStatus(r.status, r.confirmed)}</Badge>}
                </div>
                <div className="mt-2 flex gap-1.5">
                  {STATUSES.map((s) => (
                    <button
                      key={s}
                      disabled={act.busy}
                      onClick={() => (tag === s ? clearTag(day) : setTag(day, s))}
                      className={`h-8 flex-1 rounded-lg text-xs font-medium transition-colors disabled:opacity-50 ${
                        tag === s
                          ? s === 'deficit'
                            ? 'bg-emerald-500 text-zinc-950'
                            : s === 'surplus'
                              ? 'bg-rose-500 text-zinc-950'
                              : 'bg-zinc-200 text-zinc-950'
                          : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                  {tag && (
                    <button
                      disabled={act.busy}
                      onClick={() => clearTag(day)}
                      className="h-8 rounded-lg px-2 text-xs text-zinc-500 hover:bg-zinc-800"
                      aria-label="Clear tag"
                    >
                      clear
                    </button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
      <p className="mt-2 text-xs text-zinc-500">Tap a status to confirm the day; tap it again to clear.</p>
    </Card>
  )
}

// ---------------------------------------------------------------- Food

type FoodEntry = {
  id: number
  eaten_on: string
  logged_at: string
  description: string
  kind: 'product' | 'estimate'
  servings: number | string
  kcal_low: number | string
  kcal_high: number | string
  protein_g: number | string
}

function FoodSection({ today }: { today: string }) {
  const from = addDays(today, -13)
  const q = useQuery(async () => {
    const rows = check(
      await nutrition()
        .from('food_entries')
        .select('id, eaten_on, logged_at, description, kind, servings, kcal_low, kcal_high, protein_g')
        .gte('eaten_on', from)
        .order('eaten_on', { ascending: false })
        .order('logged_at', { ascending: false })
        .limit(100),
    ) as FoodEntry[] | null
    return rows ?? []
  }, [today])
  const [open, setOpen] = useState<number | null>(null)

  let lastDay = ''
  return (
    <Card title="Food · last 14 days">
      <ErrorNote error={q.error} />
      {q.loading && !q.data ? (
        <Loading />
      ) : !q.data || q.data.length === 0 ? (
        <Empty>No food logged in the last 14 days.</Empty>
      ) : (
        <ul>
          {q.data.map((e) => {
            const header = e.eaten_on !== lastDay
            lastDay = e.eaten_on
            return (
              <li key={e.id}>
                {header && (
                  <div className="mt-3 mb-1 text-xs font-medium text-zinc-500 first:mt-0">
                    {weekdayShort(e.eaten_on)} {shortDate(e.eaten_on)}
                  </div>
                )}
                {open === e.id ? (
                  <FoodEditor entry={e} onDone={() => { setOpen(null); q.reload() }} onCancel={() => setOpen(null)} />
                ) : (
                  <button
                    onClick={() => setOpen(e.id)}
                    className="flex w-full items-baseline justify-between gap-3 rounded-lg px-2 py-2 text-left hover:bg-zinc-800/60"
                  >
                    <span className="min-w-0 truncate text-sm text-zinc-100">{e.description}</span>
                    <span className="shrink-0 text-xs tabular-nums text-zinc-400">
                      {num(e.kcal_low) === num(e.kcal_high) ? int(e.kcal_low) : `${int(e.kcal_low)}–${int(e.kcal_high)}`} kcal
                      · {int(e.protein_g)}g
                    </span>
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}

function FoodEditor({ entry, onDone, onCancel }: { entry: FoodEntry; onDone: () => void; onCancel: () => void }) {
  const [description, setDescription] = useState(entry.description)
  const [low, setLow] = useState(String(num(entry.kcal_low) ?? ''))
  const [high, setHigh] = useState(String(num(entry.kcal_high) ?? ''))
  const [protein, setProtein] = useState(String(num(entry.protein_g) ?? ''))
  const act = useAction(onDone)

  function save(ev: FormEvent) {
    ev.preventDefault()
    const l = num(low)
    const h = num(high)
    const p = num(protein)
    if (!description.trim() || l === null || h === null || p === null) return act.setError('Fill in every field.')
    if (l > h) return act.setError('Low kcal must be ≤ high kcal.')
    act.run(async () =>
      nutrition()
        .from('food_entries')
        .update({ description: description.trim(), kcal_low: l, kcal_high: h, protein_g: p })
        .eq('id', entry.id),
    )
  }

  function remove() {
    if (!window.confirm(`Delete "${entry.description}"?`)) return
    act.run(async () => nutrition().from('food_entries').delete().eq('id', entry.id))
  }

  return (
    <form onSubmit={save} className="my-1 space-y-2 rounded-xl border border-zinc-700 bg-zinc-950/60 p-3">
      <Input value={description} onChange={(e) => setDescription(e.target.value)} aria-label="Description" />
      <div className="grid grid-cols-3 gap-2">
        <Field label="kcal low"><Input inputMode="decimal" value={low} onChange={(e) => setLow(e.target.value)} /></Field>
        <Field label="kcal high"><Input inputMode="decimal" value={high} onChange={(e) => setHigh(e.target.value)} /></Field>
        <Field label="protein g"><Input inputMode="decimal" value={protein} onChange={(e) => setProtein(e.target.value)} /></Field>
      </div>
      {entry.kind === 'product' && (
        <p className="text-xs text-zinc-500">Product entry ({kg(entry.servings)} serving{num(entry.servings) === 1 ? '' : 's'}).</p>
      )}
      <ErrorNote error={act.error} />
      <div className="flex gap-2">
        <Button type="submit" variant="primary" size="sm" disabled={act.busy}>Save</Button>
        <Button type="button" size="sm" onClick={onCancel}>Cancel</Button>
        <Button type="button" variant="danger" size="sm" className="ml-auto" onClick={remove} disabled={act.busy}>
          Delete
        </Button>
      </div>
    </form>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs text-zinc-500">{label}</span>
      {children}
    </label>
  )
}

// ---------------------------------------------------------------- Products

type Product = {
  id: number
  name: string
  aliases: string[] | null
  kcal_per_serving: number | string
  protein_g_per_serving: number | string
  active: boolean
}

function ProductsSection() {
  const q = useQuery(async () => {
    const rows = check(
      await nutrition()
        .from('products')
        .select('id, name, aliases, kcal_per_serving, protein_g_per_serving, active')
        .order('active', { ascending: false })
        .order('name'),
    ) as Product[] | null
    return rows ?? []
  })
  const [open, setOpen] = useState<number | 'new' | null>(null)
  const done = () => { setOpen(null); q.reload() }

  return (
    <Card
      title="Products"
      action={open !== 'new' && <Button size="sm" variant="ghost" onClick={() => setOpen('new')}>+ Add</Button>}
    >
      <ErrorNote error={q.error} />
      {open === 'new' && <ProductEditor onDone={done} onCancel={() => setOpen(null)} />}
      {q.loading && !q.data ? (
        <Loading />
      ) : !q.data || q.data.length === 0 ? (
        open !== 'new' && <Empty>No products yet.</Empty>
      ) : (
        <ul className="divide-y divide-zinc-800">
          {q.data.map((p) =>
            open === p.id ? (
              <li key={p.id}><ProductEditor product={p} onDone={done} onCancel={() => setOpen(null)} /></li>
            ) : (
              <li key={p.id}>
                <button
                  onClick={() => setOpen(p.id)}
                  className={`flex w-full items-baseline justify-between gap-3 py-2.5 text-left ${p.active ? '' : 'opacity-50'}`}
                >
                  <span className="min-w-0">
                    <span className="text-sm text-zinc-100">{p.name}</span>
                    {p.aliases && p.aliases.length > 0 && (
                      <span className="ml-2 text-xs text-zinc-500">{p.aliases.join(', ')}</span>
                    )}
                    {!p.active && <span className="ml-2 text-xs text-zinc-500">(inactive)</span>}
                  </span>
                  <span className="shrink-0 text-xs tabular-nums text-zinc-400">
                    {int(p.kcal_per_serving)} kcal · {int(p.protein_g_per_serving)}g
                  </span>
                </button>
              </li>
            ),
          )}
        </ul>
      )}
    </Card>
  )
}

function ProductEditor({ product, onDone, onCancel }: { product?: Product; onDone: () => void; onCancel: () => void }) {
  const [name, setName] = useState(product?.name ?? '')
  const [aliases, setAliases] = useState((product?.aliases ?? []).join(', '))
  const [kcal, setKcal] = useState(product ? String(num(product.kcal_per_serving) ?? '') : '')
  const [protein, setProtein] = useState(product ? String(num(product.protein_g_per_serving) ?? '') : '')
  const act = useAction(onDone)

  function save(ev: FormEvent) {
    ev.preventDefault()
    const k = num(kcal)
    const p = num(protein)
    if (!name.trim() || k === null || p === null) return act.setError('Name, kcal and protein are required.')
    const row = {
      name: name.trim(),
      aliases: aliases.split(',').map((a) => a.trim()).filter(Boolean),
      kcal_per_serving: k,
      protein_g_per_serving: p,
    }
    act.run(async () =>
      product
        ? nutrition().from('products').update(row).eq('id', product.id)
        : nutrition().from('products').insert(row),
    )
  }

  const toggleActive = () =>
    product && act.run(async () => nutrition().from('products').update({ active: !product.active }).eq('id', product.id))

  return (
    <form onSubmit={save} className="my-2 space-y-2 rounded-xl border border-zinc-700 bg-zinc-950/60 p-3">
      <Field label="Name"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
      <Field label="Aliases (comma-separated)"><Input value={aliases} onChange={(e) => setAliases(e.target.value)} /></Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="kcal / serving"><Input inputMode="decimal" value={kcal} onChange={(e) => setKcal(e.target.value)} /></Field>
        <Field label="protein g / serving"><Input inputMode="decimal" value={protein} onChange={(e) => setProtein(e.target.value)} /></Field>
      </div>
      <ErrorNote error={act.error} />
      <div className="flex gap-2">
        <Button type="submit" variant="primary" size="sm" disabled={act.busy}>{product ? 'Save' : 'Add'}</Button>
        <Button type="button" size="sm" onClick={onCancel}>Cancel</Button>
        {product && (
          <Button type="button" variant={product.active ? 'danger' : 'secondary'} size="sm" className="ml-auto" onClick={toggleActive} disabled={act.busy}>
            {product.active ? 'Deactivate' : 'Reactivate'}
          </Button>
        )}
      </div>
    </form>
  )
}

// ---------------------------------------------------------------- Targets

const TARGETS: { key: string; label: string; unit: string }[] = [
  { key: 'kcal_budget_daily', label: 'Daily kcal budget', unit: 'kcal' },
  { key: 'protein_g_daily', label: 'Daily protein', unit: 'g' },
  { key: 'goal_weight_kg', label: 'Goal weight', unit: 'kg' },
  { key: 'target_rate_kg_per_week', label: 'Target loss rate', unit: 'kg/wk' },
]

type TargetRow = { key: string; value: number | string; valid_from: string }

function TargetsSection({ today }: { today: string }) {
  const q = useQuery(async () => {
    const rows = check(
      await core().from('targets').select('key, value, valid_from').lte('valid_from', today).order('valid_from', { ascending: false }),
    ) as TargetRow[] | null
    // First row per key = the one in force today (greatest valid_from <= today).
    const current = new Map<string, TargetRow>()
    for (const r of rows ?? []) if (!current.has(r.key)) current.set(r.key, r)
    return current
  }, [today])

  return (
    <Card title="Targets">
      <ErrorNote error={q.error} />
      {q.loading && !q.data ? (
        <Loading />
      ) : (
        <div className="space-y-3">
          {TARGETS.map((t) => (
            <TargetEditor key={t.key} def={t} current={q.data?.get(t.key) ?? null} today={today} onSaved={q.reload} />
          ))}
          <p className="text-xs text-zinc-500">Saving starts a new value from today ({shortDate(today)}). Past days keep the value that applied then.</p>
        </div>
      )}
    </Card>
  )
}

function TargetEditor({ def, current, today, onSaved }: {
  def: { key: string; label: string; unit: string }
  current: TargetRow | null
  today: string
  onSaved: () => void
}) {
  const initial = current ? String(num(current.value) ?? '') : ''
  const [value, setValue] = useState(initial)
  const act = useAction(onSaved)
  const dirty = value.trim() !== initial

  function save(ev: FormEvent) {
    ev.preventDefault()
    const v = num(value.replace(',', '.'))
    if (v === null || v < 0) return act.setError('Enter a positive number.')
    act.run(async () =>
      core().from('targets').upsert({ key: def.key, value: v, valid_from: today }, { onConflict: 'user_id,key,valid_from' }),
    )
  }

  return (
    <form onSubmit={save}>
      <div className="mb-1 flex items-baseline justify-between text-xs">
        <span className="text-zinc-400">{def.label}</span>
        <span className="text-zinc-600">{current ? `since ${shortDate(current.valid_from)}` : 'not set'}</span>
      </div>
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Input inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} className="pr-14" />
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-zinc-500">{def.unit}</span>
        </div>
        <Button type="submit" size="md" variant={dirty ? 'primary' : 'secondary'} disabled={!dirty || act.busy}>Save</Button>
      </div>
      <ErrorNote error={act.error} />
    </form>
  )
}

// ---------------------------------------------------------------- Settings

const SETTINGS: { key: string; label: string; placeholder: string; validate: (v: string) => string | null }[] = [
  {
    key: 'timezone',
    label: 'Timezone (IANA)',
    placeholder: 'Asia/Jerusalem',
    validate: (v) => {
      try {
        new Intl.DateTimeFormat('en', { timeZone: v })
        return null
      } catch {
        return 'Not a valid IANA timezone.'
      }
    },
  },
  {
    key: 'week_starts_on',
    label: 'Week starts on (0=Sun … 6=Sat)',
    placeholder: '0',
    validate: (v) => (/^[0-6]$/.test(v) ? null : 'Use a digit 0–6.'),
  },
  {
    key: 'cut_start_date',
    label: 'Cut start date',
    placeholder: 'YYYY-MM-DD',
    validate: (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? null : 'Use YYYY-MM-DD.'),
  },
]

function SettingsSection() {
  const q = useQuery(async () => {
    const rows = check(await core().from('settings').select('key, value')) as { key: string; value: string }[] | null
    return new Map((rows ?? []).map((r) => [r.key, r.value]))
  })

  return (
    <Card title="Settings">
      <ErrorNote error={q.error} />
      {q.loading && !q.data ? (
        <Loading />
      ) : (
        <div className="space-y-3">
          {SETTINGS.map((s) => (
            <SettingEditor key={s.key} def={s} current={q.data?.get(s.key) ?? ''} onSaved={q.reload} />
          ))}
        </div>
      )}
    </Card>
  )
}

function SettingEditor({ def, current, onSaved }: { def: (typeof SETTINGS)[number]; current: string; onSaved: () => void }) {
  const [value, setValue] = useState(current)
  const act = useAction(onSaved)
  const dirty = value.trim() !== current

  function save(ev: FormEvent) {
    ev.preventDefault()
    const v = value.trim()
    const err = def.validate(v)
    if (err) return act.setError(err)
    act.run(async () => core().from('settings').upsert({ key: def.key, value: v }, { onConflict: 'user_id,key' }))
  }

  return (
    <form onSubmit={save}>
      <div className="mb-1 text-xs text-zinc-400">{def.label}</div>
      <div className="flex gap-2">
        <Input value={value} placeholder={def.placeholder} onChange={(e) => setValue(e.target.value)} className="flex-1" />
        <Button type="submit" variant={dirty ? 'primary' : 'secondary'} disabled={!dirty || act.busy}>Save</Button>
      </div>
      <ErrorNote error={act.error} />
    </form>
  )
}
