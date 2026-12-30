import React from 'react'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import Alert from './Alert'

vi.mock('../../ui/Icon', () => ({
  default: () => null
}))

describe('Alert', () => {
  it('dismisses an alert without a callback', () => {
    render(<Alert message='Notice' />)

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss alert' }))

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('cancels auto-dismiss when the close button is used', () => {
    vi.useFakeTimers()
    try {
      const onDismiss = vi.fn()
      render(<Alert message='Notice' onDismiss={onDismiss} autoDismiss />)

      fireEvent.click(screen.getByRole('button', { name: 'Dismiss alert' }))
      act(() => {
        vi.advanceTimersByTime(5000)
      })

      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
      expect(onDismiss).toHaveBeenCalledOnce()
    } finally {
      vi.useRealTimers()
    }
  })

  it('auto-dismisses and uses the latest callback', () => {
    vi.useFakeTimers()
    try {
      const firstCallback = vi.fn()
      const nextCallback = vi.fn()
      const { rerender } = render(<Alert message='Notice' onDismiss={firstCallback} autoDismiss />)

      act(() => {
        vi.advanceTimersByTime(4000)
      })
      rerender(<Alert message='Notice' onDismiss={nextCallback} autoDismiss />)
      act(() => {
        vi.advanceTimersByTime(1000)
      })

      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
      expect(firstCallback).not.toHaveBeenCalled()
      expect(nextCallback).toHaveBeenCalledOnce()
    } finally {
      vi.useRealTimers()
    }
  })

  it('accepts individual color overrides and keeps the default variant styling otherwise', () => {
    const { rerender } = render(<Alert message='Notice' showCloseButton={false} colors={{ color: '#005eaa' }} />)
    const alert = screen.getByRole('alert')

    expect(alert).toHaveClass('alert-info')
    expect(alert).toHaveStyle({ color: '#005eaa' })
    expect(alert.style.backgroundColor).toBe('')
    expect(alert.style.borderColor).toBe('')

    rerender(<Alert message='Notice' showCloseButton={false} />)
    expect(alert.style.color).toBe('')
  })

  it('continues to sanitize string messages', () => {
    const { container } = render(
      <Alert message={'Safe text<script>alert("unsafe")</script>'} showCloseButton={false} />
    )

    expect(screen.getByText(/Safe text/)).toBeInTheDocument()
    expect(container.querySelector('script')).toBeNull()
  })

  it('renders interactive React content', () => {
    const onClick = vi.fn()

    render(
      <Alert
        message={
          <span>
            Missing field. <button onClick={onClick}>More information</button>
          </span>
        }
        showCloseButton={false}
      />
    )

    screen.getByRole('button', { name: 'More information' }).click()

    expect(onClick).toHaveBeenCalledOnce()
  })
})
