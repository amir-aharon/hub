import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

vi.mock('../../../lib/supabase', async () => (await import('../../../test/fakeSupabase')).supabaseModule)
vi.mock('../writes', async (orig) => {
  const real = await orig<typeof import('../writes')>()
  return { ...real, setTarget: vi.fn(real.setTarget), setProductActive: vi.fn(real.setProductActive) }
})

import { fake } from '../../../test/fakeSupabase'
import { TODAY, renderScreen, seedNutrition } from '../../../test/nutritionFixtures'
import { setProductActive, setTarget } from '../writes'
import Plan from './Plan'

beforeEach(() => {
  seedNutrition()
  fake.rpcs['core.target_at'] = (a) =>
    ({ goal_weight_kg: 75, target_rate_kg_per_week: 0.5, kcal_budget_daily: 2000, protein_g_daily: 150, pace_tolerance_kg_per_week: null })[a.p_key as string] ?? null
  vi.mocked(setTarget).mockClear()
  vi.mocked(setProductActive).mockClear()
})

async function openTolerance() {
  const user = userEvent.setup()
  renderScreen(<Plan />, '/nutrition/plan')
  await user.click(await screen.findByRole('button', { name: /Pace tolerance/ }))
  return { user, input: (await screen.findByLabelText('kg / week, either way')) as HTMLInputElement }
}

describe('Plan', () => {
  it('lists the targets, showing 0.25 for an unset pace tolerance', async () => {
    renderScreen(<Plan />, '/nutrition/plan')
    expect(await screen.findByRole('button', { name: /Pace tolerance.*±0\.25 kg\/wk/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Daily budget.*2,000 kcal/ })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Plan')
  })

  describe('Pace tolerance', () => {
    it('saving 0.3 calls setTarget("pace_tolerance_kg_per_week", 0.3), valid from the server\'s today', async () => {
      const { user, input } = await openTolerance()
      expect(input).toHaveValue('0.25')
      await user.clear(input)
      await user.type(input, '0.3')
      await user.click(screen.getByRole('button', { name: 'Save' }))
      await waitFor(() => expect(setTarget).toHaveBeenCalledWith('pace_tolerance_kg_per_week', 0.3))
      expect(setTarget).toHaveBeenCalledTimes(1)
      expect(fake.on('targets', 'upsert')[0].ops[0].args[0]).toEqual({
        user_id: 'user-1',
        key: 'pace_tolerance_kg_per_week',
        value: 0.3,
        valid_from: TODAY,
      })
    })

    it('rejects 2 with "Use a number from 0.05 to 1." and writes nothing', async () => {
      const { user, input } = await openTolerance()
      await user.clear(input)
      await user.type(input, '2')
      expect(await screen.findByRole('alert')).toHaveTextContent('Use a number from 0.05 to 1.')
      expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
      await user.click(screen.getByRole('button', { name: 'Save' }))
      expect(setTarget).not.toHaveBeenCalled()
      expect(fake.on('targets', 'upsert')).toHaveLength(0)
    })

    it('rejects 0.01 too, and accepts the edges 0.05 and 1', async () => {
      const { user, input } = await openTolerance()
      await user.clear(input)
      await user.type(input, '0.01')
      expect(await screen.findByRole('alert')).toHaveTextContent('Use a number from 0.05 to 1.')
      await user.clear(input)
      await user.type(input, '0.05')
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
      await user.clear(input)
      await user.type(input, '1')
      expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
    })
  })

  describe('Products', () => {
    it('hiding a product calls setProductActive(id, false) and offers Undo', async () => {
      const user = userEvent.setup()
      renderScreen(<Plan />, '/nutrition/plan')
      const row = (await screen.findByText('Protein shake')).closest('.overflow-hidden') as HTMLElement
      await user.click(within(row).getByRole('button', { name: 'Hide' }))
      await waitFor(() => expect(setProductActive).toHaveBeenCalledWith(1, false))
      expect(setProductActive).toHaveBeenCalledTimes(1)
      const u = fake.on('products', 'update')[0]
      expect(u.ops[0].args[0]).toEqual({ active: false })
      expect(u.ops[1].args).toEqual(['id', 1])
      expect(await screen.findByText('Protein shake hidden')).toBeInTheDocument()

      await user.click(screen.getByRole('button', { name: 'Undo' }))
      await waitFor(() => expect(setProductActive).toHaveBeenLastCalledWith(1, true))
    })

    it('a hidden product shows "Show" and is dimmed with "· hidden"', async () => {
      fake.tables['nutrition.products'][1].active = false
      renderScreen(<Plan />, '/nutrition/plan')
      const row = (await screen.findByText('Rice cake · hidden')).closest('.overflow-hidden') as HTMLElement
      expect(within(row).getByRole('button', { name: 'Show' })).toBeInTheDocument()
    })

    it('a failed hide shows a message and no Undo', async () => {
      fake.onWrite = async () => ({ message: 'nope' })
      const user = userEvent.setup()
      renderScreen(<Plan />, '/nutrition/plan')
      const row = (await screen.findByText('Protein shake')).closest('.overflow-hidden') as HTMLElement
      await user.click(within(row).getByRole('button', { name: 'Hide' }))
      expect(await screen.findByText('Couldn’t save. Check your connection and try again.')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument()
    })
  })
})
