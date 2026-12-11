import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

// A chainable, awaitable stand-in for a supabase-js query builder. Every call is recorded.
type Call = { schema: string; table: string; method: string; args: unknown[] }
const mock = vi.hoisted(() => {
  const calls: Call[] = []
  const rpc = vi.fn()
  function builder(schema: string, table: string, result: { data: unknown; error: null }) {
    const b: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'gte', 'lte', 'order', 'limit', 'maybeSingle', 'insert', 'upsert', 'update', 'delete']) {
      b[m] = (...args: unknown[]) => {
        calls.push({ schema, table, method: m, args })
        return b
      }
    }
    b.then = (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => Promise.resolve(result).then(ok, bad)
    return b
  }
  const schema = (name: string) => ({
    from: (table: string) => builder(name, table, { data: [], error: null }),
    rpc: (...args: unknown[]) => rpc(name, ...args),
  })
  return { calls, rpc, schema }
})

vi.mock('../../lib/supabase', () => ({
  supabaseConfigured: true,
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: { user: { id: 'user-1' } } } }),
      signOut: vi.fn(),
    },
    schema: mock.schema,
  },
  nutrition: () => mock.schema('nutrition'),
  core: () => mock.schema('core'),
}))

import Edit from './Edit'

// Deliberately not the browser's date, so the test proves "today" comes from core.local_today.
const LOCAL_TODAY = '2026-03-15'

const writes = (table: string, method: string) => mock.calls.filter((c) => c.table === table && c.method === method)

describe('Edit', () => {
  beforeEach(() => {
    mock.calls.length = 0
    mock.rpc.mockReset()
    mock.rpc.mockImplementation(async (schema: string, fn: string) => {
      if (schema === 'core' && fn === 'local_today') return { data: LOCAL_TODAY, error: null }
      return { data: null, error: { message: `unexpected rpc ${schema}.${fn}` } }
    })
  })

  it('gets local today from core.local_today for the signed-in user', async () => {
    render(<Edit />)
    await screen.findByText('Days · last 14')
    expect(mock.rpc).toHaveBeenCalledWith('core', 'local_today', { p_user: 'user-1' })
  })

  it('tags a day with an upsert on day_tags, without user_id', async () => {
    const user = userEvent.setup()
    render(<Edit />)
    // First row is today (Sun Mar 15).
    const todayRow = (await screen.findByText('today')).closest('li')!
    await user.click(within(todayRow).getByRole('button', { name: 'deficit' }))

    await waitFor(() => expect(writes('day_tags', 'upsert')).toHaveLength(1))
    const [payload, opts] = writes('day_tags', 'upsert')[0].args as [Record<string, unknown>, Record<string, unknown>]
    expect(writes('day_tags', 'upsert')[0].schema).toBe('nutrition')
    expect(payload).toEqual({ day: LOCAL_TODAY, status: 'deficit' })
    expect(payload).not.toHaveProperty('user_id')
    expect(opts).toEqual({ onConflict: 'user_id,day' })
  })

  it('saves the daily budget to core.targets from local today', async () => {
    const user = userEvent.setup()
    render(<Edit />)
    const form = (await screen.findByText('Daily kcal budget')).closest('form')!
    await user.type(within(form).getByRole('textbox'), '1900')
    await user.click(within(form).getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(writes('targets', 'upsert')).toHaveLength(1))
    const call = writes('targets', 'upsert')[0]
    const [payload, opts] = call.args as [Record<string, unknown>, Record<string, unknown>]
    expect(call.schema).toBe('core')
    expect(payload).toEqual({ key: 'kcal_budget_daily', value: 1900, valid_from: LOCAL_TODAY })
    expect(typeof payload.value).toBe('number')
    expect(payload).not.toHaveProperty('user_id')
    expect(opts).toEqual({ onConflict: 'user_id,key,valid_from' })
  })

  it('rejects a non-numeric budget without writing', async () => {
    const user = userEvent.setup()
    render(<Edit />)
    const form = (await screen.findByText('Daily kcal budget')).closest('form')!
    await user.type(within(form).getByRole('textbox'), 'abc')
    await user.click(within(form).getByRole('button', { name: 'Save' }))
    expect(await within(form).findByText('Enter a positive number.')).toBeInTheDocument()
    expect(writes('targets', 'upsert')).toHaveLength(0)
  })
})
