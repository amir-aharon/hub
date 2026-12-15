import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'

vi.mock('../../../lib/supabase', async () => (await import('../../../test/fakeSupabase')).supabaseModule)

import { fake } from '../../../test/fakeSupabase'
import { TODAY, renderScreen, seedNutrition } from '../../../test/nutritionFixtures'
import { Progress } from './Progress'

// A cut that started 30 days before the server's today.
const progress = (over: Record<string, unknown> = {}) => ({
  latest_day: TODAY,
  latest_weight: 80,
  current_avg: 80.4,
  rate_kg_wk: -0.9,
  weigh_ins_14d: 12,
  target_rate: 0.5,
  goal_kg: 75,
  eta_weeks: 9,
  start_date: '2026-02-13',
  start_weight: 84,
  budget_hint_kcal: null,
  pace_tolerance: 0.25,
  off_pace: null,
  ...over,
})

function weights() {
  const rows = []
  for (let i = 0; i < 30; i++) {
    const day = new Date(Date.UTC(2026, 1, 14 + i)).toISOString().slice(0, 10)
    rows.push({ day, weight_kg: 84 - i * 0.12, avg_7d: 84 - i * 0.12 })
  }
  return rows
}

const seed = (p: Record<string, unknown> | null, warnings: unknown[] = []) => {
  seedNutrition()
  fake.tables['nutrition.progress'] = p ? [p] : []
  fake.tables['nutrition.weight_daily'] = weights()
  fake.tables['nutrition.pace_line'] = [
    { day: '2026-02-13', expected_kg: 84 },
    { day: '2026-05-15', expected_kg: 75 },
  ]
  fake.tables['nutrition.warnings'] = warnings
}

beforeEach(() => seed(progress()))

describe('Progress', () => {
  it('off_pace = fast: the orange card says losing faster, with the budget hint', async () => {
    seed(progress({ off_pace: 'fast', budget_hint_kcal: 400, rate_kg_wk: -0.9 }), [
      { module: 'nutrition', priority: 1, code: 'pace_ahead', text: 'losing 0.9 kg a week against a plan of 0.5' },
    ])
    renderScreen(<Progress />, '/nutrition/progress')
    expect(await screen.findByText('Losing faster than planned · budget could be ~400 kcal higher')).toBeInTheDocument()
    expect(screen.getByText('Losing 0.9 kg a week against a plan of 0.5')).toBeInTheDocument()
    expect(screen.queryByText(/too high/)).not.toBeInTheDocument()
  })

  it('off_pace = slow: the card says the budget is too high', async () => {
    seed(progress({ off_pace: 'slow', budget_hint_kcal: 250, rate_kg_wk: -0.1 }), [
      { module: 'nutrition', priority: 1, code: 'pace_behind', text: 'losing 0.1 kg a week against a plan of 0.5' },
    ])
    renderScreen(<Progress />, '/nutrition/progress')
    expect(await screen.findByText('Budget probably ~250 kcal too high')).toBeInTheDocument()
  })

  it('on pace: no pace card', async () => {
    renderScreen(<Progress />, '/nutrition/progress')
    await screen.findByText('Rate')
    expect(screen.queryByText(/Losing faster than planned/)).not.toBeInTheDocument()
    expect(screen.queryByText(/too high/)).not.toBeInTheDocument()
  })

  it('rate = null with 4 weigh-ins: "Need 7 weigh-ins · 4 so far"', async () => {
    seed(progress({ rate_kg_wk: null, weigh_ins_14d: 4, eta_weeks: null }))
    renderScreen(<Progress />, '/nutrition/progress')
    expect(await screen.findByText('Need 7 weigh-ins · 4 so far')).toBeInTheDocument()
  })

  it('a flat trend with a rate shows "Not trending down yet"', async () => {
    seed(progress({ rate_kg_wk: 0.1, eta_weeks: null }))
    renderScreen(<Progress />, '/nutrition/progress')
    expect(await screen.findByText('Not trending down yet')).toBeInTheDocument()
  })

  it('no progress row: "Set your goal to start", linking to Plan', async () => {
    seed(null)
    renderScreen(<Progress />, '/nutrition/progress')
    expect(await screen.findByText('Set your goal to start')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open Plan' })).toHaveAttribute('href', '/nutrition/plan')
    expect(screen.queryByText('Rate')).not.toBeInTheDocument()
  })

  it('a cut that starts after the server\'s today is not started yet', async () => {
    seed(progress({ start_date: '2026-03-16' }))
    renderScreen(<Progress />, '/nutrition/progress')
    expect(await screen.findByText('Set your goal to start')).toBeInTheDocument()
  })
})
