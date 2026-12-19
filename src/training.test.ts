import { describe, expect, it } from 'vitest'
import { alternativesFor, buildTrainingWeek, defaultPreferences, exerciseLibrary, hasReadiness, needsStrengthRecovery, permitted, readPreferences, trainingStage, type TrainingPreferences } from './training'
import type { WorkoutLog } from './domain'
import { makeMobility } from './mobility'
import { hasIllustration } from './MovementIllustration'

const ex = (id: string) => exerciseLibrary.find(e => e.id === id)!
const date = new Date(2026, 11, 18, 12)
const log = (day: number, id = 'knee-side-plank', comfortable = true): WorkoutLog => ({
  id: String(day), memberId: 'you', workoutId: 'training-2026-12-07-' + (day === 8 ? 1 : 3),
  completedAt: new Date(2026, 11, day, 12).toISOString(), rpe: 5,
  exerciseIds: [id], performance: [{ exerciseId: id, unit: 'seconds', weightUnit: 'lb', controlled: true, comfortable }]
})
describe('personal training rules', () => {
  it('never schedules excluded movements, including when preferred as a replacement', () => {
    const prefs: TrainingPreferences = { ...defaultPreferences, exerciseRules: {
      'wall-push-up': { excluded: true }, 'incline-push-up': { excluded: true },
      'push-up': { excluded: true }, 'bodyweight-squat': { replacementId: 'box-squat' }, 'box-squat': { excluded: true },
    } }
    const plans = buildTrainingWeek(prefs, [], 'you', date)
    expect(plans.flatMap(p => p.exercises).some(e => prefs.exerciseRules[e.id]?.excluded)).toBe(false)
    expect(plans.flatMap(p => p.exercises).some(e => e.id === 'bodyweight-squat')).toBe(true)
  })
  it('keeps swaps within the same pattern and objective', () => {
    const options = alternativesFor(ex('wall-push-up'), defaultPreferences, 0, [])
    expect(options.length).toBeGreaterThan(0)
    expect(options.every(e => e.kind === 'strength' && e.details?.pattern === 'horizontal-push')).toBe(true)
    expect(alternativesFor(ex('band-pallof-press'), defaultPreferences, 0, [])).toEqual([])
  })
  it('requires recorded control, comfort, effort and distinct days for progression', () => {
    const logs = [log(8), log(10)]
    expect(hasReadiness('knee-side-plank', logs)).toBe(true)
    expect(hasReadiness('knee-side-plank', [log(8), log(8)])).toBe(false)
    expect(hasReadiness('knee-side-plank', [...logs, log(11, 'knee-side-plank', false)])).toBe(false)
    expect(trainingStage(logs, 'you', date)).toBe(1)
    expect(trainingStage(logs.map(l => ({ ...l, performance: [] })), 'you', date)).toBe(0)
    const prefs = { ...defaultPreferences, exerciseRules: { 'side-plank': { ready: true } } }
    expect(permitted(ex('side-plank'), prefs, [])).toBe(false)
    expect(permitted(ex('side-plank'), prefs, logs)).toBe(true)
  })
  it('respects restrictions, equipment, recovery and member boundaries', () => {
    expect(permitted(ex('dumbbell-floor-press'), defaultPreferences)).toBe(false)
    const prefs = { ...defaultPreferences, limitedPatterns: ['horizontal-push' as const] }
    expect(buildTrainingWeek(prefs, [], 'you', date).flatMap(p => p.exercises).some(e => e.details?.pattern === 'horizontal-push')).toBe(false)
    expect(needsStrengthRecovery([log(17)], 'you', date)).toBe(true)
    expect(needsStrengthRecovery([{ ...log(17), memberId: 'wife' }], 'you', date)).toBe(false)
    const strain = { ...log(17), rpe: 9 }
    expect(buildTrainingWeek(defaultPreferences, [strain], 'you', date)[5]?.kind).toBe('recovery')
    expect(buildTrainingWeek(defaultPreferences, [{ ...strain, memberId: 'wife' }], 'you', date)[5]?.kind).toBe('strength')
  })
  it('preserves old preferences and history without mutating them', () => {
    expect(readPreferences({ minutes: 25, level: 'starting' }).minutes).toBe(25)
    const old = [{ ...log(8), workoutId: 'strength-a', performance: undefined }]
    const before = JSON.stringify(old)
    buildTrainingWeek(defaultPreferences, old, 'you', date)
    expect(JSON.stringify(old)).toBe(before)
    expect(trainingStage(old, 'you', date)).toBe(0)
  })
  it('has unique IDs, complete metadata and a visual or demonstration for every movement', () => {
    expect(new Set(exerciseLibrary.map(e => e.id)).size).toBe(exerciseLibrary.length)
    for (const e of exerciseLibrary) {
      expect(e.details?.steps.length, e.id).toBeGreaterThan(0)
      expect(!!e.media || !!e.demoUrl || hasIllustration(e.id), e.id).toBe(true)
    }
  })
})
describe('independent mobility', () => {
  it('builds both sessions without a workout and warms up before static holds', () => {
    const morning = makeMobility('morning', 'express', [], defaultPreferences)
    const evening = makeMobility('evening', 'extended', ['legs'], defaultPreferences)
    expect(morning.steps.reduce((n,s) => n+s.seconds, 0)).toBe(480)
    expect(evening.steps[0]).toMatchObject({ warmup: true, seconds: 300 })
    expect(evening.steps.reduce((n,s) => n+s.seconds, 0)).toBe(900)
    const prefs = { ...defaultPreferences, exerciseRules: { 'easy-walk': { excluded: true } } }
    expect(makeMobility('evening','standard',[],prefs).steps).toEqual([])
  })
})
