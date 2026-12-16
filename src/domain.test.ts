import { describe, expect, it } from 'vitest'
import { recommendProgress, type WorkoutLog } from './domain'

const log = (id: string, rpe: number, discomfort = false): WorkoutLog => ({ id, memberId: 'parent-a', workoutId: 'strength-a', completedAt: new Date().toISOString(), rpe, discomfort })

describe('progression recommendation', () => {
  it('holds progression after discomfort even when sessions were completed', () => {
    const result = recommendProgress([log('1', 3), log('2', 4, true), log('3', 4)], 'parent-a')
    expect(result.safe).toBe(false)
    expect(result.label).toBe('Hold this level')
  })

  it('asks for consistent practice before three sessions', () => {
    expect(recommendProgress([log('1', 2), log('2', 3)], 'parent-a').label).toBe('Build consistency')
  })

  it('suggests a small change after three easy sessions only', () => {
    expect(recommendProgress([log('1', 5), log('2', 6), log('3', 4)], 'parent-a').safe).toBe(true)
    expect(recommendProgress([log('1', 5), log('2', 8), log('3', 4)], 'parent-a').label).toBe('Repeat this level')
  })

  it('keeps each member progression history independent', () => {
    expect(recommendProgress([log('1', 3), log('2', 3), log('3', 3)], 'you').label).toBe('Build consistency')
  })
})
