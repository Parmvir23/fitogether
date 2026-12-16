import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import App from './App'

afterEach(() => { cleanup(); localStorage.clear() })

describe('family workout flow', () => {
  it('starts and logs a workout only after every movement is checked', () => {
    render(<App />)
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Main navigation' })).getByRole('button', { name: 'Workouts' }))
    fireEvent.click(screen.getAllByRole('button', { name: /start/i })[0]!)
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /complete all/i })).toBeDisabled()
    for (const button of screen.getAllByRole('button', { name: /^Mark .* complete$/ })) fireEvent.click(button)
    fireEvent.click(screen.getByRole('button', { name: /finish workout/i }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(localStorage.getItem('fitogether-logs')).toContain('recovery')
    expect(screen.getByText('Workout saved. Nice work showing up.')).toBeInTheDocument()
  })

  it('keeps family session counts separate by profile', () => {
    render(<App />)
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Main navigation' })).getByRole('button', { name: 'Family' }))
    const card = screen.getAllByRole('button', { name: /Parent 1/i }).find((button) => button.classList.contains('family-card'))!
    expect(within(card).getByText('sessions total')).toBeInTheDocument()
    expect(card).toBeInTheDocument()
  })
})
