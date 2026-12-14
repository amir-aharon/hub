import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'

vi.mock('../../../lib/supabase', async () => (await import('../../../test/fakeSupabase')).supabaseModule)
vi.mock('../writes', async (orig) => {
  const real = await orig<typeof import('../writes')>()
  return { ...real, restoreEntry: vi.fn(real.restoreEntry) }
})

import { fake } from '../../../test/fakeSupabase'
import { BROWSER_NOW, SCHNITZEL, TODAY, renderScreen, seedNutrition, summary } from '../../../test/nutritionFixtures'
import NutritionRoutes from '../NutritionRoutes'
import { restoreEntry } from '../writes'
import { DayView } from './DayView'

const ring = () => screen.getByRole('button', { name: /^[\d,–]+ (kcal|g|protein)/ })
const eaten = () => screen.getByText('Eaten').nextElementSibling as HTMLElement

beforeEach(() => {
  seedNutrition()
  vi.mocked(restoreEntry).mockClear()
})
afterEach(() => vi.useRealTimers())

describe('DayView', () => {
  it('shows kcal left with ± from the day row, and the eaten total', async () => {
    renderScreen(<DayView />)
    // 2000 budget - mid 1000 = 1,000 left; (1100 - 900) / 2 = ±100
    expect(await screen.findByRole('button', { name: /^1,000 kcal left · ±100\./ })).toBeInTheDocument()
    expect(eaten()).toHaveTextContent('~1,000 / 2,000')
    expect(screen.getByText("Dinner usually goes unlogged. That's expected.")).toBeInTheDocument()
  })

  it('shows "1 meal to estimate · not counted yet" when one meal is pending', async () => {
    fake.tables['nutrition.daily_summary'] = [summary(TODAY, { pending_count: 1 })]
    renderScreen(<DayView />)
    expect(await screen.findByText('1 meal to estimate · not counted yet')).toBeInTheDocument()
  })

  it('pluralises the pending pill', async () => {
    fake.tables['nutrition.daily_summary'] = [summary(TODAY, { pending_count: 2 })]
    renderScreen(<DayView />)
    expect(await screen.findByText('2 meals to estimate · not counted yet')).toBeInTheDocument()
  })

  it('shows no pending pill when nothing is pending', async () => {
    renderScreen(<DayView />)
    await screen.findByText('Schnitzel')
    expect(screen.queryByText(/to estimate · not counted yet/)).not.toBeInTheDocument()
  })

  it('shows kcal over when past the budget', async () => {
    fake.tables['nutrition.daily_summary'] = [summary(TODAY, { kcal_low: 2100, kcal_mid: 2200, kcal_high: 2300 })]
    renderScreen(<DayView />)
    expect(await screen.findByRole('button', { name: /^200 kcal over · ±100\./ })).toBeInTheDocument()
  })

  it('first run (no budget): "kcal eaten" and a Set your goal tile that links to Plan', async () => {
    fake.tables['nutrition.daily_summary'] = [summary(TODAY, { budget: null })]
    fake.rpcs['core.target_at'] = () => null
    renderScreen(<DayView />)
    expect(await screen.findByText('Set your goal to start')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /kcal eaten/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open Plan' })).toHaveAttribute('href', '/nutrition/plan')
  })

  describe('a past day (Review Focus 2)', () => {
    const PAST = '2026-03-10'
    beforeEach(() => {
      // That day's budget was 1800; today's target (2000, what target_at answers) must not repaint it.
      fake.tables['nutrition.daily_summary'].push(summary(PAST, { budget: 1800, kcal_low: 1400, kcal_mid: 1500, kcal_high: 1600 }))
      fake.tables['nutrition.food_entries'] = []
    })

    it('says "kcal under budget" and uses that day\'s own budget', async () => {
      renderScreen(<DayView date={PAST} />, `/nutrition/day/${PAST}`)
      // 1800 - 1500 = 300 under that day's budget (would be 500 with today's 2000)
      expect(await screen.findByRole('button', { name: /^300 kcal under budget · ±100\./ })).toBeInTheDocument()
      expect(eaten()).toHaveTextContent('~1,500 / 1,800')
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Tuesday')
      expect(screen.getByText('Missed something? Add it here or tell Claude.')).toBeInTheDocument()
    })

    it('says "protein short" on the protein reading', async () => {
      const user = userEvent.setup()
      renderScreen(<DayView date={PAST} />, `/nutrition/day/${PAST}`)
      await screen.findByRole('button', { name: /kcal under budget/ })
      await user.click(ring())
      expect(await screen.findByRole('button', { name: /^54 g protein short\./ })).toBeInTheDocument()
    })
  })

  describe('adding a meal (Review Focus 3)', () => {
    async function openAndFill() {
      const user = userEvent.setup()
      renderScreen(<DayView />)
      await screen.findByText('Schnitzel')
      await user.click(screen.getByRole('button', { name: 'Add food' }))
      await user.type(await screen.findByLabelText('What did you eat?'), 'Falafel')
      await user.type(screen.getByLabelText('kcal from'), '400')
      await user.type(screen.getByLabelText('kcal to'), '600')
      await user.type(screen.getByLabelText('protein grams'), '30')
      return user
    }

    it('moves Eaten before the write resolves, and keeps it once the write lands', async () => {
      let land!: () => void
      fake.onWrite = () => new Promise((r) => (land = () => r(null)))
      const user = await openAndFill()
      await user.click(screen.getByRole('button', { name: 'Add 1 item' }))
      // mid of 400-600 is 500: 1,000 -> 1,500, with the write still pending
      await waitFor(() => expect(eaten()).toHaveTextContent('~1,500'))
      expect(fake.on('food_entries', 'insert')).toHaveLength(1)
      expect(fake.on('food_entries', 'insert')[0].ops[0].args[0]).toMatchObject({
        eaten_on: TODAY, description: 'Falafel', kcal_low: 400, kcal_high: 600, protein_g: 30, kind: 'estimate',
      })
      // The database now has the meal, so the reload that follows the write reads it.
      fake.tables['nutrition.daily_summary'] = [summary(TODAY, { kcal_low: 1300, kcal_mid: 1500, kcal_high: 1700, protein_g: 126 })]
      land()
      await waitFor(() => expect(screen.queryByLabelText('What did you eat?')).not.toBeInTheDocument())
      expect(eaten()).toHaveTextContent('~1,500')
    })

    it('puts the number back to the view\'s value and shows the error when the write rejects', async () => {
      let fail!: () => void
      fake.onWrite = () => new Promise((r) => (fail = () => r({ message: 'network down' })))
      const user = await openAndFill()
      await user.click(screen.getByRole('button', { name: 'Add 1 item' }))
      await waitFor(() => expect(eaten()).toHaveTextContent('~1,500'))
      // The insert has reached the backend, and the view's value moves on while it is pending.
      await waitFor(() => expect(fail).toBeTypeOf('function'))
      fake.tables['nutrition.daily_summary'] = [summary(TODAY, { kcal_low: 1100, kcal_mid: 1200, kcal_high: 1300 })]
      fail()
      // Back to the view's current value (1,200), not the earlier 1,000 and not the optimistic 1,500.
      await waitFor(() => expect(eaten()).toHaveTextContent('~1,200'))
      expect(eaten()).not.toHaveTextContent('~1,500')
      expect(eaten()).not.toHaveTextContent('~1,000')
      // The ring is back too, and the fixed error line shows (never the raw message).
      expect(screen.getByRole('button', { name: /^800 kcal left/ })).toBeInTheDocument()
      expect(screen.getByText('Couldn’t save that. Check your connection and try again.')).toBeInTheDocument()
      expect(screen.queryByText(/network down/)).not.toBeInTheDocument()
      // The sheet stays up with what was typed.
      expect(screen.getByLabelText('What did you eat?')).toHaveValue('Falafel')
    })

    it('after a partial failure, a retry sends only the part that is missing', async () => {
      let mealFails = true
      fake.onWrite = async (c) => {
        const row = c.ops[0].args[0] as { description?: string } | undefined
        if (mealFails && row?.description === 'Falafel') return { message: 'nope' }
        return null
      }
      const user = userEvent.setup()
      renderScreen(<DayView />)
      await screen.findByText('Schnitzel')
      await user.click(screen.getByRole('button', { name: 'Add food' }))
      await user.click(await screen.findByRole('button', { name: 'One more Rice cake' }))
      await user.type(screen.getByLabelText('What did you eat?'), 'Falafel')
      await user.type(screen.getByLabelText('kcal from'), '400')
      await user.type(screen.getByLabelText('kcal to'), '600')
      await user.type(screen.getByLabelText('protein grams'), '30')
      await user.click(screen.getByRole('button', { name: 'Add 2 items' }))
      await screen.findByText('Couldn’t save that. Check your connection and try again.')
      const inserted = () => fake.on('food_entries', 'insert').map((c) => c.ops[0].args[0] as { product_id?: number; description: string })
      expect(inserted().filter((r) => r.product_id === 2)).toHaveLength(1)
      mealFails = false
      await user.click(screen.getByRole('button', { name: 'Add 2 items' }))
      await waitFor(() => expect(screen.queryByLabelText('What did you eat?')).not.toBeInTheDocument())
      expect(inserted().filter((r) => r.product_id === 2)).toHaveLength(1)
      expect(inserted().filter((r) => r.description === 'Falafel')).toHaveLength(2)
    })

    it('saves a meal with no numbers as pending: the pill appears at once and the total stays', async () => {
      fake.onWrite = () => new Promise(() => {})
      const user = userEvent.setup()
      renderScreen(<DayView />)
      await screen.findByText('Schnitzel')
      await user.click(screen.getByRole('button', { name: 'Add food' }))
      await user.type(await screen.findByLabelText('What did you eat?'), 'Soup')
      await user.click(screen.getByRole('button', { name: 'Add 1 item' }))
      expect(await screen.findByText('1 meal to estimate · not counted yet')).toBeInTheDocument()
      expect(eaten()).toHaveTextContent('~1,000')
      expect(fake.on('food_entries', 'insert')[0].ops[0].args[0]).toMatchObject({ kind: 'pending', kcal_low: null, protein_g: null })
    })

    it('refuses protein without kcal with the exact message and writes nothing', async () => {
      const user = userEvent.setup()
      renderScreen(<DayView />)
      await screen.findByText('Schnitzel')
      await user.click(screen.getByRole('button', { name: 'Add food' }))
      await user.type(await screen.findByLabelText('What did you eat?'), 'Soup')
      await user.type(screen.getByLabelText('protein grams'), '30')
      await user.click(screen.getByRole('button', { name: 'Add 1 item' }))
      expect(await screen.findByRole('alert')).toHaveTextContent('Add kcal too, or clear protein to leave it for Claude.')
      expect(fake.on('food_entries', 'insert')).toHaveLength(0)
    })
  })

  describe('deleting', () => {
    // The database after the delete / after the restore.
    const without = () => {
      fake.tables['nutrition.daily_summary'] = [summary(TODAY, { kcal_low: 400, kcal_mid: 400, kcal_high: 400, protein_g: 56 })]
      fake.tables['nutrition.food_entries'] = []
    }
    const withIt = () => {
      fake.tables['nutrition.daily_summary'] = [summary(TODAY)]
      fake.tables['nutrition.food_entries'] = [{ ...SCHNITZEL, id: 99 }]
    }

    async function deleteSchnitzel(failing = false) {
      fake.onWrite = async (c) => {
        if (failing) return { message: 'nope' }
        if (c.ops[0].method === 'delete') without()
        if (c.ops[0].method === 'insert') withIt()
        return null
      }
      const user = userEvent.setup()
      renderScreen(<DayView />)
      await user.click(await screen.findByText('Schnitzel'))
      // The swipe row's own (hidden) Delete comes first; the sheet's is portaled after it.
      await user.click((await screen.findAllByRole('button', { name: 'Delete' })).at(-1)!)
      return user
    }

    it('shows Undo, and Undo calls restoreEntry with the deleted row', async () => {
      const user = await deleteSchnitzel()
      expect(await screen.findByText('Deleted Schnitzel')).toBeInTheDocument()
      // the ring moved at once: 1,000 - 600 = 400
      await waitFor(() => expect(eaten()).toHaveTextContent('~400'))
      expect(fake.on('food_entries', 'delete')).toHaveLength(1)
      await user.click(screen.getByRole('button', { name: 'Undo' }))
      await waitFor(() => expect(restoreEntry).toHaveBeenCalledTimes(1))
      expect(restoreEntry).toHaveBeenCalledWith(SCHNITZEL)
      await waitFor(() => expect(eaten()).toHaveTextContent('~1,000'))
      expect(fake.on('food_entries', 'insert')[0].ops[0].args[0]).toMatchObject({
        eaten_on: TODAY, logged_at: SCHNITZEL.logged_at, description: 'Schnitzel', kind: 'estimate', kcal_low: 500, kcal_high: 700, protein_g: 40,
      })
    })

    it('puts the number back and shows the error when the delete fails', async () => {
      await deleteSchnitzel(true)
      await screen.findByText('Couldn’t save that. Check your connection and try again.')
      await waitFor(() => expect(eaten()).toHaveTextContent('~1,000'))
      expect(screen.queryByText('Deleted Schnitzel')).not.toBeInTheDocument()
      // The sheet's collapse timer must not hide the row after the failure.
      await new Promise((r) => setTimeout(r, 400))
      expect(screen.getByText('Schnitzel')).toBeInTheDocument()
    })

    it('puts the number back and shows the error when Undo fails', async () => {
      const user = await deleteSchnitzel()
      await screen.findByText('Deleted Schnitzel')
      await waitFor(() => expect(eaten()).toHaveTextContent('~400'))
      fake.onWrite = async () => ({ message: 'nope' })
      await user.click(screen.getByRole('button', { name: 'Undo' }))
      await screen.findByText('Couldn’t save that. Check your connection and try again.')
      await waitFor(() => expect(eaten()).toHaveTextContent('~400'))
      expect(eaten()).not.toHaveTextContent('~1,000')
    })
  })

  describe('"Today" is the server date (Review Focus 5)', () => {
    beforeEach(() => {
      // The browser is a day ahead of core.local_today.
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date(BROWSER_NOW))
    })

    it('asks for the server\'s day, never the browser\'s', async () => {
      expect(new Date().toISOString().slice(0, 10)).toBe('2026-03-16')
      renderScreen(<DayView />)
      await screen.findByText('Schnitzel')
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Today')
      expect(screen.getByText('Sunday, Mar 15')).toBeInTheDocument()
      const days = fake.calls.flatMap((c) =>
        c.ops.filter((o) => o.method === 'eq' && (o.args[0] === 'day' || o.args[0] === 'eaten_on')).map((o) => o.args[1]),
      )
      expect(days).toContain(TODAY)
      expect(days).not.toContain('2026-03-16')
      expect(fake.rpcCalls.filter((c) => c.fn === 'week_start').map((c) => c.args.p_day)).toEqual([TODAY])
      expect(fake.rpcCalls.some((c) => c.fn === 'local_today' && c.args.p_user === 'user-1')).toBe(true)
    })

    it('treats the browser\'s date as the future and sends it to Today', async () => {
      renderScreen(
        <Routes>
          <Route path="/nutrition/*" element={<NutritionRoutes />} />
        </Routes>,
        '/nutrition/day/2026-03-16',
      )
      expect(await screen.findByText('Schnitzel')).toBeInTheDocument()
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Today')
    })

    it('opens the server\'s yesterday as a past day with the Today pill', async () => {
      renderScreen(
        <Routes>
          <Route path="/nutrition/*" element={<NutritionRoutes />} />
        </Routes>,
        '/nutrition/day/2026-03-14',
      )
      expect(await screen.findByRole('button', { name: 'Today' })).toBeInTheDocument()
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Saturday')
    })
  })

  it('sends a malformed day in the URL to Today', async () => {
    renderScreen(
      <Routes>
        <Route path="/nutrition/*" element={<NutritionRoutes />} />
      </Routes>,
      '/nutrition/day/2026-3-1x',
    )
    expect(await screen.findByText('Schnitzel')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Today')
  })

  it('marks a food row logged on a later local date as "added later"', async () => {
    fake.tables['nutrition.daily_summary'].push(summary('2026-03-13'))
    fake.tables['nutrition.food_entries'] = [{ ...SCHNITZEL, id: 12, eaten_on: '2026-03-13', logged_at: '2026-03-15T08:00:00Z', description: 'Late dinner' }]
    renderScreen(<DayView date="2026-03-13" />, '/nutrition/day/2026-03-13')
    const row = (await screen.findByText('Late dinner')).closest('[role="button"]') as HTMLElement
    await waitFor(() => expect(within(row).getByText(/added later/)).toBeInTheDocument())
  })
})
