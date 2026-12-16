import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { plans } from './domain'
import { exerciseDemo } from './exerciseMedia'

describe('exercise demonstration media', () => {
  it('has a real public asset for every exercise used by a workout', () => {
    const exercises = new Map(plans.flatMap((plan) => plan.exercises).map((exercise) => [exercise.id, exercise]))
    for (const exercise of exercises.values()) {
      const demo = exerciseDemo(exercise)
      for (const source of new Set([demo.start, demo.end])) {
        expect(source.startsWith('/exercises/'), `${exercise.name} should use a public exercise asset`).toBe(true)
        expect(existsSync(join(process.cwd(), 'public', source.slice(1))), `${exercise.name} is missing ${source}`).toBe(true)
      }
    }
  })
})
