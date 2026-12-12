import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { pooled } from './testData'

const hooks = vi.hoisted(() => ({
  fetchSkill: vi.fn(),
  saveSkill: vi.fn(),
  addSkill: vi.fn(),
}))
vi.mock('./queries', async (orig) => ({ ...(await orig<typeof import('./queries')>()), ...hooks }))
vi.mock('../../lib/supabase', () => ({ supabase: {}, drums: vi.fn(), core: vi.fn() }))

import { SkillEditor } from './SkillEditor'
import { poolHints } from './Skills'

describe('SkillEditor', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    hooks.fetchSkill.mockResolvedValue({
      id: 5, name: 'Triplets', category: 'coordination', state: 'in_progress', in_cycle: true,
      steps: [{ id: 11, position: 1, title: 'snare' }, { id: 12, position: 2, title: 'accent' }],
    })
  })

  it('shows the refusal when a used step is removed', async () => {
    const user = userEvent.setup()
    hooks.saveSkill.mockRejectedValue(new Error('drums: step has sessions; rename or move it instead'))
    render(<SkillEditor skillId={5} onClose={() => {}} onSaved={() => {}} />)
    await screen.findByDisplayValue('snare')
    await user.click(screen.getAllByRole('button', { name: 'Remove step' })[0])
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Step has sessions; rename or move it instead')).toBeInTheDocument()
    expect(hooks.saveSkill).toHaveBeenCalledWith(5, { name: 'Triplets', category: 'coordination', steps: [{ id: 12, title: 'accent' }] })
  })

  it('inserting a step keeps existing step ids', async () => {
    const user = userEvent.setup()
    hooks.saveSkill.mockResolvedValue(undefined)
    render(<SkillEditor skillId={5} onClose={() => {}} onSaved={() => {}} />)
    await screen.findByDisplayValue('snare')
    await user.click(screen.getAllByRole('button', { name: 'Insert step below' })[0])
    await user.type(screen.getByLabelText('Step 2'), 'between')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(hooks.saveSkill).toHaveBeenCalledWith(5, { name: 'Triplets', category: 'coordination', steps: [
      { id: 11, title: 'snare' }, { title: 'between' }, { id: 12, title: 'accent' },
    ] })
  })

  it('locks the category of a done skill that has been in a month', async () => {
    hooks.fetchSkill.mockResolvedValue({
      id: 6, name: 'Singles', category: 'technique', state: 'done', in_cycle: true,
      steps: [{ id: 21, position: 1, title: 'one' }],
    })
    render(<SkillEditor skillId={6} onClose={() => {}} onSaved={() => {}} />)
    await screen.findByDisplayValue('one')
    expect(screen.getByRole('button', { name: 'Coordination' })).toBeDisabled()
  })

  it('lets a never-picked backlog skill change category', async () => {
    hooks.fetchSkill.mockResolvedValue({
      id: 7, name: 'Idea', category: 'technique', state: 'backlog', in_cycle: false, steps: [],
    })
    render(<SkillEditor skillId={7} onClose={() => {}} onSaved={() => {}} />)
    await screen.findByDisplayValue('Idea')
    expect(screen.getByRole('button', { name: 'Coordination' })).toBeEnabled()
  })

  it('locks the category while in progress', async () => {
    render(<SkillEditor skillId={5} onClose={() => {}} onSaved={() => {}} />)
    await screen.findByDisplayValue('snare')
    expect(screen.getByRole('button', { name: 'Technique' })).toBeDisabled()
  })
})

describe('poolHints', () => {
  it('builds the picking hints', () => {
    expect(poolHints(pooled({
      skill_id: 1, name: 'Samba', category: 'coordination', step_count: 6, last_step_position: 4,
      explored_count: 2, unblocks: ['Song C'], left_cycle_month: '2026-10-01',
    }))).toEqual(['6 steps', 'last at step 4', 'tried 2× while exploring', 'unblocks Song C', 'back from Oct'])
    expect(poolHints(pooled({ skill_id: 2, name: 'x', category: 'technique', step_count: 0 }))).toEqual(['no steps yet'])
  })
})
