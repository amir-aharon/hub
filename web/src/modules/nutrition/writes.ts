// Nutrition writes. Each throws a readable Error; none recompute KPIs (the views do).
import { core, nutrition } from '../../lib/supabase'
import { check, fetchLocalToday, userId } from '../../lib/query'
import { num } from '../../lib/format'
import { FOOD_COLUMNS } from './queries'
import type { FoodEntry, Status } from './queries'

// ---- meal input rules (Review Focus 1) ----

export type MealValue = { text: string; lo: number; hi: number; protein: number } | { text: string }
export type MealRaw = { text: string; lo: string | number | null; hi: string | number | null; protein: string | number | null }

export const PROTEIN_NEEDS_KCAL = 'Add kcal too, or clear protein to leave it for Claude.'

export function parseMealInput(raw: MealRaw): { ok: true; value: MealValue } | { ok: false; error: string } {
  const text = raw.text.trim()
  if (!text) return { ok: false, error: 'Describe the meal.' }
  const filled = (v: string | number | null) => v !== null && String(v).trim() !== ''
  const parse = (v: string | number | null, label: string): number | { error: string } => {
    const n = num(typeof v === 'string' ? v.trim().replace(',', '.') : v)
    return n === null || n < 0 ? { error: `${label} must be a number, 0 or more.` } : n
  }
  const hasLo = filled(raw.lo)
  const hasHi = filled(raw.hi)
  const hasProtein = filled(raw.protein)
  if (!hasLo && !hasHi) {
    if (hasProtein) return { ok: false, error: PROTEIN_NEEDS_KCAL }
    return { ok: true, value: { text } }
  }
  const a = parse(hasLo ? raw.lo : raw.hi, hasLo ? 'kcal' : 'kcal to')
  if (typeof a === 'object') return { ok: false, error: a.error }
  let b = a
  if (hasLo && hasHi) {
    const h = parse(raw.hi, 'kcal to')
    if (typeof h === 'object') return { ok: false, error: h.error }
    b = h
  }
  let protein = 0
  if (hasProtein) {
    const p = parse(raw.protein, 'Protein')
    if (typeof p === 'object') return { ok: false, error: p.error }
    protein = p
  }
  return { ok: true, value: { text, lo: Math.min(a, b), hi: Math.max(a, b), protein } }
}

// ---- food ----

export async function addProduct(day: string, productId: number, count: number): Promise<void> {
  if (!(count > 0)) throw new Error('Servings must be more than 0.')
  const p = check(
    await nutrition().from('products').select('id, name, kcal_per_serving, protein_g_per_serving').eq('id', productId).maybeSingle(),
  ) as { id: number; name: string; kcal_per_serving: number | string; protein_g_per_serving: number | string } | null
  if (!p) throw new Error('That product no longer exists.')
  const kcal = Number(p.kcal_per_serving) * count
  check(
    await nutrition().from('food_entries').insert({
      eaten_on: day,
      description: count === 1 ? p.name : `${count} × ${p.name}`,
      product_id: p.id,
      servings: count,
      kcal_low: kcal,
      kcal_high: kcal,
      protein_g: Number(p.protein_g_per_serving) * count,
      kind: 'product',
    }),
  )
}

export async function addMeal(day: string, meal: MealValue): Promise<void> {
  const row =
    'lo' in meal
      ? { description: meal.text, kcal_low: meal.lo, kcal_high: meal.hi, protein_g: meal.protein, kind: 'estimate' }
      : { description: meal.text, kcal_low: null, kcal_high: null, protein_g: null, kind: 'pending' }
  check(await nutrition().from('food_entries').insert({ eaten_on: day, servings: 1, ...row }))
}

export type EntryPatch = { description?: string; servings?: number; kcal_low?: number; kcal_high?: number; protein_g?: number }

export async function updateEntry(id: number, patch: EntryPatch): Promise<void> {
  const cur = check(await nutrition().from('food_entries').select('kind').eq('id', id).maybeSingle()) as { kind: string } | null
  if (!cur) throw new Error('That entry no longer exists.')
  const update: Record<string, unknown> = {}
  if (patch.description !== undefined) {
    if (!patch.description.trim()) throw new Error('Description can’t be empty.')
    update.description = patch.description.trim()
  }
  if (patch.servings !== undefined) {
    if (!(patch.servings > 0)) throw new Error('Servings must be more than 0.')
    update.servings = patch.servings
  }
  const { kcal_low: lo, kcal_high: hi, protein_g: p } = patch
  const anyNum = lo !== undefined || hi !== undefined || p !== undefined
  if (anyNum) {
    if (cur.kind === 'pending' && (lo === undefined || hi === undefined || p === undefined))
      throw new Error('A meal to estimate needs kcal from, kcal to and protein together.')
    if (lo !== undefined && hi !== undefined && lo > hi) throw new Error('kcal from must not be above kcal to.')
    if ([lo, hi, p].some((v) => v !== undefined && !(v >= 0))) throw new Error('Numbers must be 0 or more.')
    if (lo !== undefined) update.kcal_low = lo
    if (hi !== undefined) update.kcal_high = hi
    if (p !== undefined) update.protein_g = p
    if (cur.kind === 'pending') update.kind = 'estimate' // same update as the numbers (check constraint)
  }
  if (Object.keys(update).length === 0) return
  check(await nutrition().from('food_entries').update(update).eq('id', id))
}

export async function deleteEntry(id: number): Promise<FoodEntry> {
  const e = check(await nutrition().from('food_entries').select(FOOD_COLUMNS).eq('id', id).maybeSingle()) as FoodEntry | null
  if (!e) throw new Error('That entry no longer exists.')
  check(await nutrition().from('food_entries').delete().eq('id', id))
  return e
}

/** Re-inserts the same values (new id). Keeps logged_at so "added later" stays right. */
export async function restoreEntry(e: FoodEntry): Promise<void> {
  check(
    await nutrition().from('food_entries').insert({
      eaten_on: e.eaten_on,
      logged_at: e.logged_at,
      description: e.description,
      product_id: e.product_id,
      kind: e.kind,
      servings: e.servings,
      kcal_low: e.kcal_low,
      kcal_high: e.kcal_high,
      protein_g: e.protein_g,
    }),
  )
}

// ---- tags ----

export async function setTag(day: string, status: Status): Promise<void> {
  check(await nutrition().from('day_tags').upsert({ day, status }, { onConflict: 'user_id,day' }))
}

export async function clearTag(day: string): Promise<void> {
  check(await nutrition().from('day_tags').delete().eq('day', day))
}

// ---- targets and settings ----

export async function setTarget(key: string, value: number): Promise<void> {
  if (!Number.isFinite(value)) throw new Error('Enter a number.')
  const today = await fetchLocalToday()
  const uid = await userId()
  check(await core().from('targets').upsert({ user_id: uid, key, value, valid_from: today }, { onConflict: 'user_id,key,valid_from' }))
}

export async function setSetting(key: string, value: string): Promise<void> {
  const uid = await userId()
  check(await core().from('settings').upsert({ user_id: uid, key, value }, { onConflict: 'user_id,key' }))
}

// ---- products ----

export type ProductInput = {
  id?: number
  name: string
  aliases: string[]
  kcal_per_serving: number
  protein_g_per_serving: number
}

export async function saveProduct(p: ProductInput): Promise<void> {
  if (!p.name.trim()) throw new Error('Name is required.')
  if (!(p.kcal_per_serving >= 0) || !(p.protein_g_per_serving >= 0)) throw new Error('kcal and protein must be 0 or more.')
  const row = {
    name: p.name.trim(),
    aliases: p.aliases.map((a) => a.trim()).filter(Boolean),
    kcal_per_serving: p.kcal_per_serving,
    protein_g_per_serving: p.protein_g_per_serving,
  }
  check(p.id !== undefined ? await nutrition().from('products').update(row).eq('id', p.id) : await nutrition().from('products').insert(row))
}

export async function setProductActive(id: number, active: boolean): Promise<void> {
  check(await nutrition().from('products').update({ active }).eq('id', id))
}
