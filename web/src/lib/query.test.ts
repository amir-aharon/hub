import { describe, expect, it } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { useQuery } from './query'

describe('useQuery', () => {
  it('does not show the previous key\'s error while the new key loads', async () => {
    const pending = new Promise<string>(() => {})
    const { result, rerender } = renderHook(({ k }) => useQuery(() => (k === 'bad' ? Promise.reject(new Error('boom')) : pending), [k]), {
      initialProps: { k: 'bad' },
    })
    await waitFor(() => expect(result.current.error).toBe('boom'))
    rerender({ k: 'next' })
    expect(result.current.error).toBeNull()
  })
})
