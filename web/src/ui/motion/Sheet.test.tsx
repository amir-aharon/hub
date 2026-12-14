import { describe, expect, it } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import { renderScreen } from '../../test/nutritionFixtures'
import { Sheet } from './Sheet'

describe('Sheet', () => {
  it('blocks text selection while a pointer is down on the body, but not on an input', async () => {
    renderScreen(
      <Sheet open onClose={() => {}} title="T">
        <p>some text</p>
        <input aria-label="field" />
      </Sheet>,
    )
    const dialog = await screen.findByRole('dialog')
    expect(dialog).not.toHaveClass('select-none')
    fireEvent.pointerDown(screen.getByText('some text'), { pointerId: 1, clientY: 0 })
    expect(dialog).toHaveClass('select-none')
    fireEvent.pointerUp(screen.getByText('some text'), { pointerId: 1 })
    expect(dialog).not.toHaveClass('select-none')
    fireEvent.pointerDown(screen.getByLabelText('field'), { pointerId: 2, clientY: 0 })
    expect(dialog).not.toHaveClass('select-none')
  })
})
