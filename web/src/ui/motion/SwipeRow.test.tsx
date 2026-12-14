import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MotionConfig } from 'motion/react'
import { SwipeRow } from './SwipeRow'

describe('SwipeRow (collapse=false)', () => {
  it('a double tap on the action fires onDelete once, and again after it has settled', async () => {
    const onDelete = vi.fn()
    render(
      <MotionConfig reducedMotion="never">
        <SwipeRow collapse={false} label="Hide" onDelete={onDelete} onTap={() => {}}>
          row
        </SwipeRow>
      </MotionConfig>,
    )
    const hide = screen.getByRole('button', { name: 'Hide' })
    // Two taps in the same tick: the second lands during the spring-back.
    fireEvent.click(hide)
    fireEvent.click(hide)
    expect(onDelete).toHaveBeenCalledTimes(1)
    // Once the spring settles the guard resets, so a later tap works again.
    await waitFor(
      () => {
        fireEvent.click(hide)
        expect(onDelete.mock.calls.length).toBeGreaterThanOrEqual(2)
      },
      { timeout: 4000, interval: 200 },
    )
  })
})
