// Shared setup for the nutrition screen tests: a wrapper with the router and motion kit
// (reduced motion, so springs jump to their end), and a seeded fake backend.
import type { ReactElement } from 'react'
import { render } from '@testing-library/react'
import { MotionConfig } from 'motion/react'
import { MemoryRouter } from 'react-router-dom'
import { MotionKitProvider } from '../ui/motion'
import { fake } from './fakeSupabase'

/** What core.local_today says. The tests keep the system clock on the other side of midnight. */
export const TODAY = '2026-03-15'
export const YESTERDAY = '2026-03-14'
/** The browser clock: one day later than the server's "today". */
export const BROWSER_NOW = '2026-03-16T12:00:00Z'

export function renderScreen(ui: ReactElement, path = '/nutrition') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <MotionConfig reducedMotion="always">
        <MotionKitProvider tabBar>{ui}</MotionKitProvider>
      </MotionConfig>
    </MemoryRouter>,
  )
}

export type SummaryOver = Partial<Record<string, unknown>>

export function summary(day: string, over: SummaryOver = {}) {
  return {
    day,
    kcal_low: 900,
    kcal_mid: 1000,
    kcal_high: 1100,
    protein_g: 96,
    budget: 2000,
    provisional_status: 'deficit',
    tag_status: null,
    status: 'deficit',
    confirmed: false,
    pending_count: 0,
    ...over,
  }
}

export const SCHNITZEL = {
  id: 11,
  eaten_on: TODAY,
  logged_at: '2026-03-15T10:30:00Z',
  description: 'Schnitzel',
  product_id: null,
  kind: 'estimate',
  servings: 1,
  kcal_low: 500,
  kcal_high: 700,
  protein_g: 40,
}

/** Seeds today with a 2000 kcal budget, 150 g protein, 900-1100 kcal eaten and one logged meal. */
export function seedNutrition() {
  fake.reset()
  fake.rpcs['core.local_today'] = () => TODAY
  fake.rpcs['core.week_start'] = () => '2026-03-09'
  fake.rpcs['core.target_at'] = (a) => (a.p_key === 'protein_g_daily' ? 150 : 2000)
  fake.tables['nutrition.daily_summary'] = [summary(TODAY)]
  fake.tables['nutrition.food_entries'] = [{ ...SCHNITZEL }]
  fake.tables['nutrition.products'] = [
    { id: 1, name: 'Protein shake', aliases: [], kcal_per_serving: 160, protein_g_per_serving: 30, active: true },
    { id: 2, name: 'Rice cake', aliases: [], kcal_per_serving: 35, protein_g_per_serving: 1, active: true },
  ]
  fake.tables['core.settings'] = [{ key: 'timezone', value: 'Asia/Jerusalem' }]
}
