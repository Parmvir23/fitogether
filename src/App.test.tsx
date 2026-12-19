import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, within, waitFor } from '@testing-library/react'
import App from './App'

beforeEach(() => { localStorage.setItem('fitogether-private-profiles', JSON.stringify({ you: { age: null, completed: true } })) })
afterEach(() => { cleanup(); localStorage.clear() })
const navigate = (name: string) => fireEvent.click(within(screen.getByRole('navigation', { name: 'Main navigation' })).getByRole('button', { name }))
describe('personal workout flow', () => {
  it('guides every movement and keeps previous history', async () => {
    const old = { id: 'old', memberId: 'you', workoutId: 'strength-a', completedAt: '2025-01-01T12:00:00Z' }
    localStorage.setItem('fitogether-logs', JSON.stringify([old]))
    render(<App />)
    navigate('Workouts')
    fireEvent.click(screen.getAllByRole('button', { name: 'Start' })[0]!)
    const dialog = screen.getByRole('dialog', { name: /full-body strength/i })
    expect(within(dialog).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0')
    for (let i=0; i<12 && within(dialog).queryByRole('button', { name: 'Start movement' }); i++) {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Start movement' }))
      fireEvent.click(within(dialog).getByRole('button', { name: 'Complete movement' }))
    }
    fireEvent.click(within(dialog).getByRole('button', { name: /finish & save quest/i }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const logs = JSON.parse(localStorage.getItem('fitogether-logs') ?? '[]')
    expect(logs).toHaveLength(2); expect(logs[0]).toEqual(old)
  })
  it('saves morning and evening independently without creating workouts', async () => {
    render(<App />)
    navigate('Mobility')
    fireEvent.click(screen.getByRole('button', { name: 'Start session' }))
    for (let i=0; i<15 && screen.queryByRole('button', { name: 'Done, next movement' }); i++)
      fireEvent.click(screen.getByRole('button', { name: 'Done, next movement' }))
    fireEvent.click(screen.getByRole('button', { name: 'Finish & save' }))
    await waitFor(() => expect(screen.getByText('Mobility session saved.')).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: 'Evening Unwind' }))
    expect(screen.getByText('Not completed today')).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('fitogether-mobility-v1:you') ?? '[]')).toHaveLength(1)
    expect(localStorage.getItem('fitogether-logs')).toBeNull()
  })
  it('persists and restores exercise exclusions in the library', async () => {
    render(<App />)
    navigate('Library')
    fireEvent.change(screen.getByPlaceholderText('Name, alias or muscle'), { target: { value: 'Wall push-up' } })
    fireEvent.click(screen.getByText('Adapt this exercise'))
    fireEvent.click(screen.getByRole('button', { name: 'Exclude from future workouts' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Restore to future workouts' })).toBeInTheDocument())
    expect(JSON.parse(localStorage.getItem('fitogether-training-preferences') ?? '{}').you.exerciseRules['wall-push-up'].excluded).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Restore to future workouts' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Exclude from future workouts' })).toBeInTheDocument())
  })
})
