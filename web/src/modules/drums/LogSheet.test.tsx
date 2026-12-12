import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { pooled, q } from './testData'

const hooks = vi.hoisted(() => ({
  fetchSteps: vi.fn(),
  logSession: vi.fn(),
  updateSession: vi.fn(),
  deleteSession: vi.fn(),
  addSkill: vi.fn(),
  usePool: vi.fn(),
}))
vi.mock('./queries', async (orig) => ({ ...(await orig<typeof import('./queries')>()), ...hooks }))
vi.mock('../../lib/query', async (orig) => ({
  ...(await orig<typeof import('../../lib/query')>()),
  fetchLocalToday: () => Promise.resolve('2026-12-12'),
}))
vi.mock('../../lib/supabase', () => ({ supabase: {}, drums: vi.fn(), core: vi.fn() }))

import { LogSheet } from './LogSheet'

const steps = [{ id: 11, position: 1, title: 'snare triplets' }, { id: 12, position: 2, title: 'accent on 1' }]

describe('LogSheet', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    hooks.fetchSteps.mockResolvedValue(steps)
    hooks.usePool.mockReturnValue(q([pooled({ skill_id: 7, name: 'RLRK fills', category: 'technique' })]))
  })

  it('Save stays disabled without a step in active mode', async () => {
    const user = userEvent.setup()
    render(<LogSheet mode="active" skill={{ skill_id: 5, name: 'Triplets' }} onClose={() => {}} onSaved={() => {}} />)
    await screen.findByRole('button', { name: '1 · snare triplets' })
    await user.click(screen.getByRole('button', { name: '20' }))
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: '2 · accent on 1' }))
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
  })

  it('logs today with the chosen step and minutes', async () => {
    const user = userEvent.setup()
    const onSaved = vi.fn()
    hooks.logSession.mockResolvedValue(undefined)
    render(<LogSheet mode="active" skill={{ skill_id: 5, name: 'Triplets' }} onClose={() => {}} onSaved={onSaved} />)
    await user.click(await screen.findByRole('button', { name: '1 · snare triplets' }))
    await user.click(screen.getByRole('button', { name: '15' }))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(hooks.logSession).toHaveBeenCalledWith({ skillId: 5, stepId: 11, playedOn: '2026-12-12', minutes: 15, note: null })
    expect(onSaved).toHaveBeenCalled()
  })

  it('Yesterday logs the previous local day', async () => {
    const user = userEvent.setup()
    hooks.logSession.mockResolvedValue(undefined)
    render(<LogSheet mode="active" skill={{ skill_id: 5, name: 'Triplets' }} onClose={() => {}} onSaved={() => {}} />)
    await user.click(await screen.findByRole('button', { name: '1 · snare triplets' }))
    await user.click(screen.getByRole('button', { name: '10' }))
    await user.click(screen.getByRole('button', { name: 'Yesterday' }))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(hooks.logSession).toHaveBeenCalledWith(expect.objectContaining({ playedOn: '2026-12-11' }))
  })

  it('exploring mode allows no step', async () => {
    const user = userEvent.setup()
    hooks.fetchSteps.mockResolvedValue([])
    hooks.logSession.mockResolvedValue(undefined)
    render(<LogSheet mode="exploring" category="technique" onClose={() => {}} onSaved={() => {}} />)
    await user.click(screen.getByRole('button', { name: 'RLRK fills' }))
    await user.click(screen.getByRole('button', { name: '10' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled())
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(hooks.logSession).toHaveBeenCalledWith(expect.objectContaining({ skillId: 7, stepId: null }))
  })

  it('shows a database error inline', async () => {
    const user = userEvent.setup()
    hooks.logSession.mockRejectedValue(new Error('drums: skill not active or exploring on 2026-12-12'))
    render(<LogSheet mode="active" skill={{ skill_id: 5, name: 'Triplets' }} onClose={() => {}} onSaved={() => {}} />)
    await user.click(await screen.findByRole('button', { name: '1 · snare triplets' }))
    await user.click(screen.getByRole('button', { name: '20' }))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Skill not active or exploring on 2026-12-12')).toBeInTheDocument()
  })
})
