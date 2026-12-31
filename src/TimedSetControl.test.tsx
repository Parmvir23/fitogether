import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { TimedSetControl } from './TimedSetControl'

afterEach(() => vi.useRealTimers())

it('excludes paused time and records actual seconds when stopped', () => {
  vi.useFakeTimers()
  const onRecord = vi.fn()
  render(<TimedSetControl seconds={20} label="Left side" onRecord={onRecord}/>)
  fireEvent.click(screen.getByRole('button', {name:'Start timer'}))
  act(() => vi.advanceTimersByTime(4000))
  fireEvent.click(screen.getByRole('button', {name:'Pause timer'}))
  act(() => vi.advanceTimersByTime(10000))
  expect(screen.getByRole('timer')).toHaveTextContent('0:16')
  fireEvent.click(screen.getByRole('button', {name:'Resume timer'}))
  act(() => vi.advanceTimersByTime(2000))
  fireEvent.click(screen.getByRole('button', {name:'Stop timer'}))
  expect(onRecord).toHaveBeenCalledExactlyOnceWith(6)
  expect(screen.getByRole('button', {name:'Reset timer'})).toBeEnabled()
})

it('records the prescribed duration once when the timer ends', () => {
  vi.useFakeTimers()
  const onRecord = vi.fn()
  render(<TimedSetControl seconds={3} label="Set timer" onRecord={onRecord}/>)
  fireEvent.click(screen.getByRole('button', {name:'Start timer'}))
  act(() => vi.advanceTimersByTime(8000))
  expect(onRecord).toHaveBeenCalledExactlyOnceWith(3)
  expect(screen.getByRole('status')).toHaveTextContent('Review and complete the set')
})
