// Fixtures for the drums screen tests.
import type { QueryState } from '../../lib/query'
import type { ActiveSkill, OpenCycle, PoolSkill } from './queries'

export function q<T>(data: T | null): QueryState<T> {
  return { data, loading: false, error: null, reload: () => {} }
}

export const cycle = (over: Partial<OpenCycle> = {}): OpenCycle => ({
  id: 1, label_month: '2026-12-01', started_on: '2026-11-28', due_on: '2026-12-25', due: false,
  weekend_start: '2026-12-26', weekend_end: '2026-12-27', ...over,
})

export const active = (over: Partial<ActiveSkill> & Pick<ActiveSkill, 'skill_id' | 'name' | 'category'>): ActiveSkill => ({
  state: 'in_progress', done_on: null, month_n: 1, step_count: 3, cycle_sessions: 4,
  recent: [{ id: 1, played_on: '2026-12-10', minutes: 20, note: null, position: 2, title: 'two' }],
  category_exploring: false, explored: [], ...over,
})

export const pooled = (over: Partial<PoolSkill> & Pick<PoolSkill, 'skill_id' | 'name' | 'category'>): PoolSkill => ({
  state: 'backlog', done_on: null, step_count: 2, last_step_position: null, last_step_title: null,
  explored_count: 0, unblocks: [], left_cycle_month: null, ...over,
})
