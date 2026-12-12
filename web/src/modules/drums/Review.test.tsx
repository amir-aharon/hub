import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { active, cycle, pooled, q } from './testData'

const hooks = vi.hoisted(() => ({
  useOpenCycle: vi.fn(),
  useActiveSkills: vi.fn(),
  usePool: vi.fn(),
  startCycle: vi.fn(),
  setSkillState: vi.fn(),
}))
vi.mock('./queries', async (orig) => ({ ...(await orig<typeof import('./queries')>()), ...hooks }))
vi.mock('../../lib/supabase', () => ({ supabase: {}, drums: vi.fn(), core: vi.fn() }))

import Review from './Review'

const render_ = () => render(<MemoryRouter><Review /></MemoryRouter>)

const skills = [
  active({ skill_id: 1, name: 'Singles', category: 'technique', state: 'done', done_on: '2026-12-02', category_exploring: true }),
  active({ skill_id: 5, name: 'Triplets', category: 'coordination' }),
  active({ skill_id: 9, name: 'Shuffle', category: 'time_feel' }),
]
const pool = [
  pooled({ skill_id: 20, name: 'RLRK fills', category: 'technique' }),
  pooled({ skill_id: 21, name: 'Ghost grooves', category: 'technique', step_count: 0 }),
  pooled({ skill_id: 22, name: '7/8 groove', category: 'time_feel' }),
]

describe('Review', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    hooks.useOpenCycle.mockReturnValue(q(cycle({ due: true })))
    hooks.useActiveSkills.mockReturnValue(q(skills))
    hooks.usePool.mockReturnValue(q(pool))
  })

  it('is closed before the due date', () => {
    hooks.useOpenCycle.mockReturnValue(q(cycle({ due: false })))
    render_()
    expect(screen.getByText(/review opens on Dec 25/)).toBeInTheDocument()
  })

  it('Next stays disabled until every skill has an outcome', async () => {
    const user = userEvent.setup()
    render_()
    const next = screen.getByRole('button', { name: /Next: pick skills/ })
    expect(next).toBeDisabled()
    const [triplets, shuffle] = screen.getAllByRole('button', { name: 'Extend' })
    await user.click(triplets)
    expect(next).toBeDisabled()
    await user.click(shuffle)
    expect(next).toBeEnabled()
  })

  it('Start is disabled with 2 skills and with a missing category, enabled when covered', async () => {
    const user = userEvent.setup()
    hooks.startCycle.mockResolvedValue(2)
    render_()
    for (const b of screen.getAllByRole('button', { name: 'Extend' })) await user.click(b)
    await user.click(screen.getByRole('button', { name: /Next: pick skills/ }))
    const start = screen.getByRole('button', { name: 'Start January' })
    expect(start).toBeDisabled()
    expect(screen.getByText(/missing Technique/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /RLRK fills/ }))
    expect(start).toBeEnabled()
    await user.click(start)
    expect(hooks.startCycle).toHaveBeenCalledWith({ 5: 'extended', 9: 'extended' }, [20])
  })

  it('more than 4 skills disables Start', async () => {
    const user = userEvent.setup()
    hooks.usePool.mockReturnValue(q([
      ...pool,
      pooled({ skill_id: 23, name: 'Samba', category: 'coordination' }),
    ]))
    render_()
    for (const b of screen.getAllByRole('button', { name: 'Extend' })) await user.click(b)
    await user.click(screen.getByRole('button', { name: /Next: pick skills/ }))
    await user.click(screen.getByRole('button', { name: /RLRK fills/ }))
    await user.click(screen.getByRole('button', { name: /7\/8 groove/ }))
    await user.click(screen.getByRole('button', { name: /Samba/ }))
    expect(screen.getByRole('button', { name: 'Start January' })).toBeDisabled()
  })

  it('skills without steps are not pickable', async () => {
    const user = userEvent.setup()
    render_()
    for (const b of screen.getAllByRole('button', { name: 'Extend' })) await user.click(b)
    await user.click(screen.getByRole('button', { name: /Next: pick skills/ }))
    expect(screen.getByRole('button', { name: /Ghost grooves/ })).toBeDisabled()
    expect(screen.getByText('add steps first')).toBeInTheDocument()
  })

  it('first use skips straight to picking', () => {
    hooks.useOpenCycle.mockReturnValue(q(null))
    hooks.useActiveSkills.mockReturnValue(q([]))
    render_()
    expect(screen.getByRole('heading', { name: 'Pick your first skills' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Start' })).toBeDisabled()
  })
})
