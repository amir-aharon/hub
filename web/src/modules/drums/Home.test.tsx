import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { active, cycle, q } from './testData'

const hooks = vi.hoisted(() => ({
  useOpenCycle: vi.fn(),
  useActiveSkills: vi.fn(),
  useCategoryDays: vi.fn(),
  markDone: vi.fn(),
  undoDone: vi.fn(),
}))
vi.mock('./queries', async (orig) => ({ ...(await orig<typeof import('./queries')>()), ...hooks }))
vi.mock('../../lib/supabase', () => ({ supabase: {}, drums: vi.fn(), core: vi.fn() }))

import Home from './Home'

const render_ = () => render(<MemoryRouter><Home /></MemoryRouter>)

describe('drums Home', () => {
  beforeEach(() => {
    hooks.useCategoryDays.mockReturnValue(q([]))
    hooks.useActiveSkills.mockReturnValue(q([]))
  })

  it('shows the review banner when due', () => {
    hooks.useOpenCycle.mockReturnValue(q(cycle({ due: true })))
    render_()
    expect(screen.getByRole('link', { name: /Review weekend Dec 26–27/ })).toHaveAttribute('href', '/drums/review')
  })

  it('hides the banner mid-month', () => {
    hooks.useOpenCycle.mockReturnValue(q(cycle()))
    render_()
    expect(screen.queryByText(/Review weekend/)).not.toBeInTheDocument()
  })

  it('shows the first-use empty state with no cycle', () => {
    hooks.useOpenCycle.mockReturnValue(q(null))
    render_()
    expect(screen.getByRole('button', { name: 'Pick your first skills' })).toBeInTheDocument()
  })

  it('shows active skills with their last sessions and a Log button', () => {
    hooks.useOpenCycle.mockReturnValue(q(cycle()))
    hooks.useActiveSkills.mockReturnValue(q([active({ skill_id: 5, name: 'Triplet coordination', category: 'coordination', month_n: 2 })]))
    render_()
    expect(screen.getByText('Triplet coordination')).toBeInTheDocument()
    expect(screen.getByText(/month 2/)).toBeInTheDocument()
    expect(screen.getByText(/Dec 10 · step 2 · 20 min/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Log' })).toBeInTheDocument()
  })

  it('done skill shows the exploring badge and explored sessions', () => {
    hooks.useOpenCycle.mockReturnValue(q(cycle()))
    hooks.useActiveSkills.mockReturnValue(q([active({
      skill_id: 1, name: 'Singles 16ths', category: 'technique', state: 'done', done_on: '2026-12-02',
      category_exploring: true, explored: [{ id: 9, played_on: '2026-12-08', minutes: 15, skill_name: 'RLRK fills' }],
    })]))
    render_()
    expect(screen.getByText('exploring')).toBeInTheDocument()
    expect(screen.getByText(/Dec 8 · RLRK fills · 15 min/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Log' })).toBeInTheDocument()
  })

  it('a done skill in a still-locked category has no Log button', () => {
    hooks.useOpenCycle.mockReturnValue(q(cycle()))
    hooks.useActiveSkills.mockReturnValue(q([
      active({ skill_id: 1, name: 'A', category: 'coordination', state: 'done', done_on: '2026-12-02' }),
      active({ skill_id: 2, name: 'B', category: 'coordination' }),
    ]))
    render_()
    expect(screen.getAllByRole('button', { name: 'Log' })).toHaveLength(1)
  })
})
