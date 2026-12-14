import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

vi.mock('../../../lib/supabase', async () => (await import('../../../test/fakeSupabase')).supabaseModule)
vi.mock('../writes', async (orig) => {
  const real = await orig<typeof import('../writes')>()
  return { ...real, setTag: vi.fn(real.setTag), clearTag: vi.fn(real.clearTag) }
})

import { fake } from '../../../test/fakeSupabase'
import { TODAY, YESTERDAY, renderScreen, seedNutrition, summary } from '../../../test/nutritionFixtures'
import { clearTag, setTag } from '../writes'
import { DayView } from './DayView'
import { TagTile } from './TagTile'

const prev = () => screen.getByRole('button', { name: 'Previous day' })
const next = () => screen.getByRole('button', { name: 'Next day' })
const h1 = () => screen.getByRole('heading', { level: 1 })
const tile = () => screen.getByRole('heading', { name: 'Tag the day' }).parentElement!.parentElement!

beforeEach(() => {
  seedNutrition()
  fake.tables['nutrition.daily_summary'].push(summary(YESTERDAY, { provisional_status: 'even', status: 'even' }))
  vi.mocked(setTag).mockClear()
  vi.mocked(clearTag).mockClear()
})

async function open() {
  const user = userEvent.setup()
  renderScreen(<DayView />)
  await screen.findByText('Schnitzel')
  await waitFor(() => expect(screen.getByRole('button', { name: /^Deficit/ })).toBeEnabled())
  return user
}

describe('TagTile', () => {
  it('starts on the viewed day', async () => {
    await open()
    expect(tile()).toHaveTextContent('Today · Sun, Mar 15')
  })

  it('‹ moves the tile to yesterday without changing the day view\'s title', async () => {
    const user = await open()
    await user.click(prev())
    expect(tile()).toHaveTextContent('Yesterday · Sat, Mar 14')
    expect(h1()).toHaveTextContent('Today')
    expect(screen.getByText('Sunday, Mar 15')).toBeInTheDocument()
    // and the food log is still today's
    expect(screen.getByText('Schnitzel')).toBeInTheDocument()
  })

  it('tapping Surplus tags yesterday; tapping it again clears the tag', async () => {
    // The database keeps the tag, so the reload after the write agrees with the screen.
    fake.onWrite = async (c) => {
      const row = fake.tables['nutrition.daily_summary'].find((r) => r.day === YESTERDAY)!
      if (c.ops[0].method === 'upsert') Object.assign(row, { tag_status: 'surplus', status: 'surplus', confirmed: true })
      if (c.ops[0].method === 'delete') Object.assign(row, { tag_status: null, status: 'even', confirmed: false })
      return null
    }
    const user = await open()
    await user.click(prev())
    await user.click(screen.getByRole('button', { name: /^Surplus/ }))
    await waitFor(() => expect(setTag).toHaveBeenCalledWith(YESTERDAY, 'surplus'))
    expect(setTag).toHaveBeenCalledTimes(1)
    expect(fake.on('day_tags', 'upsert')[0].ops[0].args[0]).toEqual({ day: YESTERDAY, status: 'surplus' })
    expect(screen.getByRole('button', { name: /^Surplus/ })).toHaveAttribute('aria-pressed', 'true')

    await user.click(screen.getByRole('button', { name: /^Surplus/ }))
    await waitFor(() => expect(clearTag).toHaveBeenCalledWith(YESTERDAY))
    expect(clearTag).toHaveBeenCalledTimes(1)
    expect(setTag).toHaveBeenCalledTimes(1)
    expect(fake.on('day_tags', 'delete')[0].ops[1].args).toEqual(['day', YESTERDAY])
    expect(screen.getByRole('button', { name: /^Surplus/ })).toHaveAttribute('aria-pressed', 'false')
  })

  it('shows the tag state, and undoes it with a message when the write fails', async () => {
    let fail!: () => void
    fake.onWrite = () => new Promise((r) => (fail = () => r({ message: 'nope' })))
    const user = await open()
    await user.click(screen.getByRole('button', { name: /^Even/ }))
    // Optimistic first, while the write is still pending ...
    expect(screen.getByRole('button', { name: /^Even/ })).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() => expect(fail).toBeTypeOf('function'))
    fail()
    // ... then rolled back with the message.
    expect(await screen.findByText("Couldn't save the tag.")).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('button', { name: /^Even/ })).toHaveAttribute('aria-pressed', 'false'))
  })

  it('a throwing onTagged callback is not a failed save', async () => {
    const user = userEvent.setup()
    renderScreen(<TagTile viewedDay={TODAY} today={TODAY} onTagged={() => { throw new Error('boom') }} />)
    await waitFor(() => expect(screen.getByRole('button', { name: /^Even/ })).toBeEnabled())
    await user.click(screen.getByRole('button', { name: /^Even/ }))
    await waitFor(() => expect(setTag).toHaveBeenCalledWith(TODAY, 'even'))
    expect(screen.queryByText("Couldn't save the tag.")).not.toBeInTheDocument()
  })

  it('shows "Couldn\'t load · Retry" when a reload fails, even with rows already shown', async () => {
    const user = userEvent.setup()
    renderScreen(<TagTile viewedDay={TODAY} today={TODAY} />)
    await waitFor(() => expect(screen.getByRole('button', { name: /^Even/ })).toBeEnabled())
    expect(screen.queryByText(/Couldn't load/)).not.toBeInTheDocument()
    // Saving works, but the read that follows it fails.
    fake.readError = (c) => c.table === 'daily_summary'
    await user.click(screen.getByRole('button', { name: /^Even/ }))
    expect(await screen.findByText(/Couldn't load/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument()
    // Retry recovers.
    fake.readError = () => false
    await user.click(screen.getByRole('button', { name: 'Retry' }))
    await waitFor(() => expect(screen.queryByText(/Couldn't load/)).not.toBeInTheDocument())
  })

  it('› is disabled on today and enabled after going back', async () => {
    const user = await open()
    expect(next()).toBeDisabled()
    await user.click(prev())
    expect(next()).toBeEnabled()
    await user.click(next())
    expect(next()).toBeDisabled()
    expect(tile()).toHaveTextContent('Today · Sun, Mar 15')
  })

  it('‹ is disabled at today − 13 and not before', async () => {
    const user = await open()
    for (let i = 0; i < 12; i++) await user.click(prev())
    expect(tile()).toHaveTextContent('Tue, Mar 3')
    expect(prev()).toBeEnabled()
    await user.click(prev())
    expect(tile()).toHaveTextContent('Mon, Mar 2') // 2026-03-15 minus 13 days
    expect(prev()).toBeDisabled()
    await user.click(prev())
    expect(tile()).toHaveTextContent('Mon, Mar 2')
    expect(h1()).toHaveTextContent('Today')
  })

  it('the 14-day window comes from the server date, not the browser clock', async () => {
    await open()
    const reads = fake.on('daily_summary', 'select').filter((c) => c.ops.some((o) => o.method === 'gte'))
    const tileRead = reads.find((c) => c.ops.some((o) => o.method === 'lte' && o.args[1] === TODAY && c.ops.some((p) => p.method === 'gte' && p.args[1] === '2026-03-02')))
    expect(tileRead).toBeDefined()
  })
})
