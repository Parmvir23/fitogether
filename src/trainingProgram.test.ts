import { beforeEach, describe, expect, it } from 'vitest'
import { defaultPreferences, exerciseLibrary, permitted, type TrainingPreferences } from './training'
import { catalogById } from './catalog'
import { generateTrainingProgram, isTrainingProgram, programWeekPlans, validateTrainingProgram } from './trainingProgram'
import { activateLocalProgram, readLocalPrograms, saveLocalDraft } from './programStore'

const start = new Date(2026, 11, 28, 12)
const generate = (prefs: TrainingPreferences = defaultPreferences, seed = 'acceptance', logs = []) =>
  generateTrainingProgram(prefs, logs, 'you', seed, start)

describe('four-week program generator', () => {
  it('is deterministic and schedules the selected frequency and weekdays', () => {
    const first = generate()
    const second = generate()
    expect(first.errors).toEqual([])
    expect(first.program).toBeDefined()
    expect(first.program?.id).toBe(second.program?.id)
    expect(first.program?.weeks).toEqual(second.program?.weeks)
    for (const week of first.program!.weeks) {
      expect(week.sessions).toHaveLength(defaultPreferences.weeklyFrequency)
      expect(week.sessions.map(session => session.day).sort()).toEqual([...defaultPreferences.trainingDays].sort())
      for (const session of week.sessions) {
        expect(session.exercises.length).toBeGreaterThanOrEqual(3)
        expect(session.estimatedMinutes).toBeLessThanOrEqual(defaultPreferences.minutes + 3)
        expect(session.warmup).toBeTruthy()
        expect(session.cooldown).toBeTruthy()
        expect(session.restPeriod).toBeTruthy()
      }
    }
  })

  it('respects explicit exercise exclusions, equipment, location, and discomfort', () => {
    const baseline = generate().program!
    const firstId = baseline.weeks[0]!.sessions[0]!.exercises[0]!.id
    const prefs = { ...defaultPreferences, excludedExerciseIds: [firstId], equipment: ['band'] as TrainingPreferences['equipment'] }
    const result = generate(prefs)
    expect(result.errors).toEqual([])
    expect(result.program?.weeks.flatMap(week => week.sessions).flatMap(session => session.exercises).some(item => item.id === firstId)).toBe(false)
    expect(result.program?.weeks.flatMap(week => week.sessions).flatMap(session => session.exercises).every(item => permitted(item, prefs))).toBe(true)
    expect(generate({ ...defaultPreferences, painReported: true }).program).toBeUndefined()
    expect(generate({ ...defaultPreferences, painReported: true }).errors[0]).toContain('paused')
  })

  it('balances foundational patterns and clearly reports equipment without reviewed mappings', () => {
    const prefs = { ...defaultPreferences, equipment:['band','dumbbells'] as TrainingPreferences['equipment'], equipmentItems: [{ id:'jump-rope', name:'Jump rope', type:'other' as const }] }
    const result = generate(prefs)
    expect(result.errors).toEqual([])
    expect(result.warnings.join(' ')).toContain('Jump rope is saved')
    const patterns = new Set(result.program!.weeks[0]!.sessions.flatMap(session => session.exercises)
      .map(exercise => catalogById.get(exercise.id)?.movementPattern).filter(Boolean))
    expect(patterns.has('squat')).toBe(true)
    expect(patterns.has('push-h')).toBe(true)
    expect(patterns.has('pull-h')).toBe(true)
    expect(patterns.has('hinge')).toBe(true)
  })

  it('rejects invalid schedules, empty seeds, and profiles with too few eligible exercises', () => {
    expect(generate({ ...defaultPreferences, weeklyFrequency: 4 }).errors[0]).toContain('exactly 4')
    expect(generate(defaultPreferences, '   ').errors[0]).toContain('non-empty')
    const noMovements = exerciseLibrary.map(item => item.id)
    const result = generate({ ...defaultPreferences, excludedExerciseIds: noMovements })
    expect(result.program).toBeUndefined()
    expect(result.errors.join(' ')).toContain('needs at least 3 compatible exercises')
  })

  it('invalidates a saved program when its required profile changes and marks off days as rest', () => {
    const program = generate().program!
    const usedExercise = program.weeks[0]!.sessions[0]!.exercises[0]!.id
    expect(validateTrainingProgram(program, { ...defaultPreferences, excludedExerciseIds: [usedExercise] })).not.toEqual([])
    const plans = programWeekPlans(program, start)
    expect(plans).toHaveLength(7)
    expect(plans.filter(plan => plan.exercises.length)).toHaveLength(3)
    expect(plans.filter(plan => !plan.exercises.length).every(plan => plan.title === 'Rest & recovery')).toBe(true)
  })

  it('rejects malformed saved program data without throwing', () => {
    expect(isTrainingProgram(null)).toBe(false)
    expect(isTrainingProgram({ ...generate().program!, weeks:[null, {}, {}, {}] })).toBe(false)
  })
})

describe('local program persistence', () => {
  beforeEach(() => localStorage.clear())

  it('replaces drafts, activates only the chosen draft, and scopes data to a profile', () => {
    const first = generate(defaultPreferences, 'first').program!
    const second = generate(defaultPreferences, 'second').program!
    saveLocalDraft('you', first)
    saveLocalDraft('you', second)
    saveLocalDraft('wife', first)
    expect(readLocalPrograms('you')).toHaveLength(1)
    expect(readLocalPrograms('wife')).toHaveLength(1)
    const active = activateLocalProgram('you', second.id)
    expect(active).toHaveLength(1)
    expect(active[0]?.status).toBe('active')
    expect(readLocalPrograms('wife')[0]?.status).toBe('draft')
    expect(() => activateLocalProgram('you', first.id)).toThrow('no longer available')
  })
})
