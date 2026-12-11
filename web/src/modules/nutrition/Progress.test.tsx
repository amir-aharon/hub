import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { ProgressRow, QueryState } from './queries'

const hooks = vi.hoisted(() => ({
  useProgress: vi.fn(),
  useWeightSeries: vi.fn(),
  usePaceLine: vi.fn(),
  useWarnings: vi.fn(),
}))
vi.mock('./queries', () => hooks)
vi.mock('../../lib/supabase', () => ({ supabase: {}, nutrition: vi.fn(), core: vi.fn() }))

import Progress from './Progress'

function q<T>(data: T | null): QueryState<T> {
  return { data, loading: false, error: null, reload: () => {} }
}

const allNull: ProgressRow = {
  latest_day: null, latest_weight: null, current_avg: null, rate_kg_wk: null, weigh_ins_14d: null,
  target_rate: null, goal_kg: null, eta_weeks: null, start_date: null, start_weight: null, budget_hint_kcal: null,
}

const losing: ProgressRow = {
  ...allNull,
  latest_day: '2026-12-11', latest_weight: 82.1, current_avg: 82.4, rate_kg_wk: -0.6, weigh_ins_14d: 12,
  target_rate: 0.5, goal_kg: 76, eta_weeks: 10.2,
}

const series = [
  { day: '2026-12-09', weight_kg: 82.6, avg_7d: 82.7 },
  { day: '2026-12-10', weight_kg: 82.3, avg_7d: 82.5 },
  { day: '2026-12-11', weight_kg: 82.1, avg_7d: 82.4 },
]

function renderProgress() {
  return render(<MemoryRouter><Progress /></MemoryRouter>)
}

describe('Progress', () => {
  beforeEach(() => {
    hooks.useProgress.mockReturnValue(q(losing))
    hooks.useWeightSeries.mockReturnValue(q(series))
    hooks.usePaceLine.mockReturnValue(q([{ day: '2026-12-10', expected_kg: 82.5 }]))
    hooks.useWarnings.mockReturnValue(q([]))
  })

  it('shows "no weigh-ins yet" when the progress row is all null and the series is empty', () => {
    hooks.useProgress.mockReturnValue(q(allNull))
    hooks.useWeightSeries.mockReturnValue(q([]))
    hooks.usePaceLine.mockReturnValue(q([]))
    expect(() => renderProgress()).not.toThrow()
    // Once in the summary card, once in place of the chart.
    expect(screen.getAllByText('no weigh-ins yet').length).toBeGreaterThanOrEqual(1)
    expect(screen.queryByText(/No targets set yet/)).not.toBeInTheDocument()
  })

  it('shows the no-targets message when there is no progress row at all', () => {
    hooks.useProgress.mockReturnValue(q(null))
    hooks.useWeightSeries.mockReturnValue(q([]))
    hooks.usePaceLine.mockReturnValue(q([]))
    expect(() => renderProgress()).not.toThrow()
    expect(screen.getByText(/No targets set yet/)).toBeInTheDocument()
    expect(screen.getByText('no weigh-ins yet')).toBeInTheDocument()
  })

  it('shows the rate and ETA when losing', () => {
    renderProgress()
    expect(screen.getByText('↓0.6/wk')).toBeInTheDocument()
    expect(screen.getByText('~11 wks to 76')).toBeInTheDocument()
    expect(screen.getByText('82.4')).toBeInTheDocument()
  })

  it('handles numeric strings from the view', () => {
    hooks.useProgress.mockReturnValue(
      q({ ...losing, current_avg: '82.4', rate_kg_wk: '-0.6', eta_weeks: '10.2', goal_kg: '76' }),
    )
    renderProgress()
    expect(screen.getByText('↓0.6/wk')).toBeInTheDocument()
    expect(screen.getByText('~11 wks to 76')).toBeInTheDocument()
  })

  it('says "not losing" when there is a rate but no ETA', () => {
    hooks.useProgress.mockReturnValue(q({ ...losing, rate_kg_wk: 0.2, eta_weeks: null }))
    renderProgress()
    expect(screen.getByText('↑0.2/wk')).toBeInTheDocument()
    expect(screen.getByText('not losing')).toBeInTheDocument()
  })

  it('shows the budget hint when there is one', () => {
    hooks.useProgress.mockReturnValue(q({ ...losing, budget_hint_kcal: 150 }))
    renderProgress()
    expect(screen.getByText('~150 kcal')).toBeInTheDocument()
  })
})
