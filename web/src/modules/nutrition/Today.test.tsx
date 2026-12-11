import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { DailySummaryRow, QueryState, TodayRow, WarningRow, WeekData } from './queries'

const hooks = vi.hoisted(() => ({
  useToday: vi.fn(),
  useWeek: vi.fn(),
  useWarnings: vi.fn(),
}))
vi.mock('./queries', () => hooks)
vi.mock('../../lib/supabase', () => ({ supabase: {}, nutrition: vi.fn(), core: vi.fn() }))

import Today from './Today'

function q<T>(data: T | null): QueryState<T> {
  return { data, loading: false, error: null, reload: () => {} }
}

const baseToday: TodayRow = {
  day: '2026-12-11',
  budget: 2000,
  kcal_low: 900,
  kcal_mid: 1000,
  kcal_high: 1100,
  space_left: 1000,
  space_left_low: 900,
  space_left_high: 1100,
  protein_g: 96,
  protein_target: 150,
}

function row(day: string, status: DailySummaryRow['status'], confirmed: boolean): DailySummaryRow {
  return {
    day, kcal_low: 1500, kcal_mid: 1600, kcal_high: 1700, protein_g: 120, budget: 2000,
    provisional_status: status, tag_status: confirmed ? status : null, status, confirmed,
  }
}

const weekStart = '2026-12-06'
const week: WeekData = {
  today: '2026-12-11',
  weekStart,
  days: [
    { day: '2026-12-06', row: row('2026-12-06', 'deficit', true) },
    { day: '2026-12-07', row: row('2026-12-07', 'surplus', false) },
    { day: '2026-12-08', row: null },
    { day: '2026-12-09', row: null },
    { day: '2026-12-10', row: null },
    { day: '2026-12-11', row: null },
    { day: '2026-12-12', row: null },
  ],
  balance: { week_start: weekStart, deficit: 1, even: 0, surplus: 1, unconfirmed: 1, balance: 0 },
}

const warnings: WarningRow[] = [
  { module: 'nutrition', priority: 1, code: 'no_weigh_in', text: 'No weigh-in for 4 days' },
  { module: 'nutrition', priority: 2, code: 'low_protein', text: 'Protein under target 3 days running' },
]

function renderToday() {
  return render(<MemoryRouter><Today /></MemoryRouter>)
}

describe('Today', () => {
  beforeEach(() => {
    hooks.useToday.mockReturnValue(q(baseToday))
    hooks.useWeek.mockReturnValue(q(week))
    hooks.useWarnings.mockReturnValue(q(warnings))
  })

  it('shows space left with its range and protein', () => {
    renderToday()
    expect(screen.getByText('Space left today')).toBeInTheDocument()
    expect(screen.getByText('1000')).toBeInTheDocument()
    expect(screen.getByText('900–1100 kcal')).toBeInTheDocument()
    expect(screen.getByText('96 / 150 g')).toBeInTheDocument()
  })

  it('shows how far over budget when space left is negative', () => {
    hooks.useToday.mockReturnValue(
      q({ ...baseToday, kcal_mid: 2435, space_left: -435, space_left_low: -660, space_left_high: -210 }),
    )
    renderToday()
    expect(screen.getByText('Over budget today')).toBeInTheDocument()
    expect(screen.getByText('435')).toBeInTheDocument()
    expect(screen.getByText('210–660 kcal over')).toBeInTheDocument()
  })

  it('accepts numeric strings from the view', () => {
    hooks.useToday.mockReturnValue(
      q({ ...baseToday, budget: '2000', space_left: '1000', space_left_low: '900', space_left_high: '1100', protein_g: '96', protein_target: '150' }),
    )
    renderToday()
    expect(screen.getByText('1000')).toBeInTheDocument()
    expect(screen.getByText('900–1100 kcal')).toBeInTheDocument()
    expect(screen.getByText('96 / 150 g')).toBeInTheDocument()
  })

  it('shows a set-targets message when there is no budget', () => {
    hooks.useToday.mockReturnValue(q({ ...baseToday, budget: null }))
    renderToday()
    expect(screen.getByText(/No calorie budget set yet/)).toBeInTheDocument()
  })

  it('renders a 7-day week strip with confirmed and provisional statuses', () => {
    renderToday()
    const cells = screen.getAllByTitle(/^[A-Z][a-z]{2} \d+: /)
    expect(cells).toHaveLength(7)
    expect(cells[0]).toHaveAttribute('title', 'Dec 6: deficit')
    expect(cells[0]).toHaveTextContent('deficit')
    expect(cells[0]).not.toHaveTextContent('~')
    expect(cells[1]).toHaveAttribute('title', 'Dec 7: ~ surplus')
    expect(cells[1]).toHaveTextContent('~ surplus')
    expect(screen.getByText('1 unconfirmed')).toBeInTheDocument()
  })

  it('renders every warning as text', () => {
    renderToday()
    expect(screen.getByText('No weigh-in for 4 days')).toBeInTheDocument()
    expect(screen.getByText('Protein under target 3 days running')).toBeInTheDocument()
  })
})
