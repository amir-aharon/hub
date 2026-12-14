import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../lib/supabase', async () => (await import('../../test/fakeSupabase')).supabaseModule)

import { fake } from '../../test/fakeSupabase'
import type { FoodEntry } from './queries'
import { PROTEIN_NEEDS_KCAL, clearTag, parseMealInput, restoreEntry, setProductActive, setTag, setTarget } from './writes'

const meal = (o: Partial<{ text: string; lo: string; hi: string; protein: string }>) => ({ text: 'x', lo: '', hi: '', protein: '', ...o })

describe('parseMealInput (Review Focus 1)', () => {
  it('saves a meal with no numbers as pending', () => {
    expect(parseMealInput(meal({}))).toEqual({ ok: true, value: { text: 'x' } })
  })

  it('treats "kcal from" alone as low = high, with protein 0', () => {
    expect(parseMealInput(meal({ lo: '400' }))).toEqual({ ok: true, value: { text: 'x', lo: 400, hi: 400, protein: 0 } })
  })

  it('treats "to" alone as low = high too', () => {
    expect(parseMealInput(meal({ hi: '350' }))).toEqual({ ok: true, value: { text: 'x', lo: 350, hi: 350, protein: 0 } })
  })

  it('swaps a "to" below "from"', () => {
    expect(parseMealInput(meal({ lo: '600', hi: '400' }))).toEqual({ ok: true, value: { text: 'x', lo: 400, hi: 600, protein: 0 } })
  })

  it('keeps protein when kcal is given', () => {
    expect(parseMealInput(meal({ lo: '400', hi: '500', protein: '30' }))).toEqual({
      ok: true,
      value: { text: 'x', lo: 400, hi: 500, protein: 30 },
    })
  })

  it('refuses protein without any kcal, with the exact message', () => {
    const r = parseMealInput(meal({ protein: '30' }))
    expect(r).toEqual({ ok: false, error: 'Add kcal too, or clear protein to leave it for Claude.' })
    expect(PROTEIN_NEEDS_KCAL).toBe('Add kcal too, or clear protein to leave it for Claude.')
  })

  it('accepts a decimal comma and rejects negatives and text', () => {
    expect(parseMealInput(meal({ lo: '400,5' }))).toMatchObject({ ok: true, value: { lo: 400.5 } })
    expect(parseMealInput(meal({ lo: '-1' }))).toMatchObject({ ok: false })
    expect(parseMealInput(meal({ lo: 'abc' }))).toMatchObject({ ok: false })
  })

  it('needs a description', () => {
    expect(parseMealInput(meal({ text: '  ' }))).toMatchObject({ ok: false })
  })
})

describe('writes', () => {
  beforeEach(() => {
    fake.reset()
    fake.rpcs['core.local_today'] = () => '2026-03-15'
  })

  it('setTag upserts the day and status; clearTag deletes that day', async () => {
    await setTag('2026-03-14', 'surplus')
    const up = fake.on('day_tags', 'upsert')[0]
    expect(up.ops[0].args).toEqual([{ day: '2026-03-14', status: 'surplus' }, { onConflict: 'user_id,day' }])
    await clearTag('2026-03-14')
    const del = fake.on('day_tags', 'delete')[0]
    expect(del.ops[1]).toEqual({ method: 'eq', args: ['day', '2026-03-14'] })
  })

  it('setTarget writes from the server\'s today, not the browser clock', async () => {
    await setTarget('pace_tolerance_kg_per_week', 0.3)
    expect(fake.on('targets', 'upsert')[0].ops[0].args[0]).toEqual({
      user_id: 'user-1',
      key: 'pace_tolerance_kg_per_week',
      value: 0.3,
      valid_from: '2026-03-15',
    })
    await expect(setTarget('x', Number.NaN)).rejects.toThrow('Enter a number.')
  })

  it('setProductActive updates the active flag of that product', async () => {
    await setProductActive(7, false)
    const u = fake.on('products', 'update')[0]
    expect(u.ops[0].args[0]).toEqual({ active: false })
    expect(u.ops[1]).toEqual({ method: 'eq', args: ['id', 7] })
  })

  it('restoreEntry re-inserts the same values and keeps logged_at', async () => {
    const e: FoodEntry = {
      id: 5,
      eaten_on: '2026-03-14',
      logged_at: '2026-03-15T08:00:00Z',
      description: 'Schnitzel',
      product_id: null,
      kind: 'estimate',
      servings: 1,
      kcal_low: 400,
      kcal_high: 600,
      protein_g: 30,
    }
    await restoreEntry(e)
    expect(fake.on('food_entries', 'insert')[0].ops[0].args[0]).toEqual({
      eaten_on: '2026-03-14',
      logged_at: '2026-03-15T08:00:00Z',
      description: 'Schnitzel',
      product_id: null,
      kind: 'estimate',
      servings: 1,
      kcal_low: 400,
      kcal_high: 600,
      protein_g: 30,
    })
  })

  it('restoreEntry restores a pending entry with null numbers', async () => {
    await restoreEntry({
      id: 6, eaten_on: '2026-03-15', logged_at: '2026-03-15T08:00:00Z', description: 'Soup', product_id: null,
      kind: 'pending', servings: 1, kcal_low: null, kcal_high: null, protein_g: null,
    })
    expect(fake.on('food_entries', 'insert')[0].ops[0].args[0]).toMatchObject({ kind: 'pending', kcal_low: null, kcal_high: null, protein_g: null })
  })
})
