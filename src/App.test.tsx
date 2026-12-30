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
    fireEvent.click(screen.getByRole('button', { name: 'Monday, Strength' }))
    fireEvent.click(screen.getByRole('button', { name: 'Start' }))
    const dialog = screen.getByRole('dialog', { name: /full-body strength/i })
    expect(within(dialog).getByRole('progressbar')).toHaveAttribute('value', '0')
    const reps = within(dialog).getByLabelText('Reps', {exact:true})
    fireEvent.change(reps,{target:{value:'8'}})
    fireEvent.click(within(dialog).getByRole('button',{name:'Complete set'}))
    fireEvent.click(within(dialog).getByRole('button',{name:/skip remaining|next movement/i}))
    for (let i=0; i<12 && within(dialog).queryByRole('button',{name:'Skip movement'}); i++) {
      fireEvent.click(within(dialog).getByRole('button',{name:'Skip movement'}))
    }
    fireEvent.click(within(dialog).getByRole('button', { name: /finish & save quest/i }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const logs = JSON.parse(localStorage.getItem('fitogether-logs') ?? '[]')
    expect(logs).toHaveLength(2); expect(logs[0]).toEqual(old)
    expect(logs[1].execution.movements[0].sets[0]).toMatchObject({amount:8,status:'completed'})
    expect(logs[1].rpe).toBeUndefined()
  })
  it('saves morning and evening independently without creating workouts', async () => {
    render(<App />)
    navigate('Mobility')
    fireEvent.click(screen.getByRole('button', { name: 'Start session' }))
    const guide = screen.getByRole('region', { name:'Guided mobility session' })
    for (let i = 0; i < 30; i++) {
      const next = within(guide).queryByRole('button', {name:/^Complete (side|movement)$/})
      if (!next) break
      fireEvent.click(next)
    }
    fireEvent.change(within(guide).getByLabelText('How did it feel? (optional)'), { target:{value:'comfortable'} })
    fireEvent.click(within(guide).getByRole('button', { name:'Finish & save' }))
    await waitFor(() => expect(screen.getByText('Mobility session saved.')).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name:'Evening Unwind' }))
    expect(screen.getByRole('heading', { name:'Evening Unwind' })).toBeInTheDocument()
    const history = JSON.parse(localStorage.getItem('fitogether-mobility-v1:you') ?? '[]')
    expect(history).toHaveLength(1)
    expect(history[0]).toMatchObject({type:'morning',feedback:'comfortable'})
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
