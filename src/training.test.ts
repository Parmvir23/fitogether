import { generateTrainingProgram } from './trainingProgram'
import { describe, expect, it } from 'vitest'
import { alternativesFor, defaultPreferences, exerciseLibrary, hasReadiness, needsStrengthRecovery, permitted, readPreferences, trainingStage, type TrainingPreferences } from './training'
import { newMovement } from './workoutPerformance'
import type { WorkoutLog } from './domain'
import { exerciseFrames } from './exerciseMedia'

const ex = (id: string) => exerciseLibrary.find(e => e.id === id)!
const date = new Date(2026, 11, 18, 12)
const log = (day: number, id = 'knee-side-plank', comfortable = true): WorkoutLog => {
  const exercise = ex(id)
  const movement = newMovement(exercise)
  movement.resolved = true
  movement.sets = movement.sets.map(set => ({ ...set,status:'completed',amount:movement.target.min ?? 20,
    right:movement.target.min ?? 20,controlled:true,sensation:comfortable ? 'none' : 'discomfort',rir:3 }))
  const workoutId = 'training-2026-12-07-' + (day === 8 ? 1 : 3)
  return {
    id:String(day),memberId:'you',workoutId,completedAt:new Date(2026,11,day,12).toISOString(),rpe:5,workoutKind:'strength',
    exerciseIds:[id],execution:{version:1,sensation:'none',
      plan:{id:workoutId,title:'Strength',kind:'strength',duration:30,focus:'Test',exercises:[exercise],day:1},movements:[movement]},
  }
}
describe('personal training rules', () => {
  it('never schedules excluded movements, including when preferred as a replacement', () => {
    const prefs: TrainingPreferences = { ...defaultPreferences, exerciseRules: {
      'wall-push-up': { excluded: true }, 'incline-push-up': { excluded: true },
      'push-up': { excluded: true }, 'bodyweight-squat': { replacementId: 'box-squat' }, 'box-squat': { excluded: true },
    } }
    const plans = generateTrainingProgram(prefs, [], 'you','test',date).program!.weeks[0]!.sessions
    expect(plans.flatMap(p => p.exercises).some(e => prefs.exerciseRules[e.id]?.excluded)).toBe(false)
    expect(plans.flatMap(p => p.exercises).some(e => e.id === 'bodyweight-squat')).toBe(true)
  })
  it('keeps swaps within the same pattern and objective', () => {
    const options = alternativesFor(ex('wall-push-up'), defaultPreferences, [])
    expect(options.length).toBeGreaterThan(0)
    expect(options.every(e => e.kind === 'strength' && e.details?.pattern === 'horizontal-push')).toBe(true)
    expect(alternativesFor(ex('band-pallof-press'), defaultPreferences, [])).toEqual([])
  })
  it('requires recorded control, comfort, effort and distinct days for progression', () => {
    const logs = [log(8), log(10)]
    expect(hasReadiness('knee-side-plank', logs)).toBe(true)
    expect(hasReadiness('knee-side-plank', [log(8), log(8)])).toBe(false)
    expect(hasReadiness('knee-side-plank', [...logs, log(11, 'knee-side-plank', false)])).toBe(false)
    expect(trainingStage(logs, 'you', date)).toBe(1)
    expect(trainingStage(logs.map(l => ({ ...l, execution: undefined })), 'you', date)).toBe(0)
    const prefs = { ...defaultPreferences, exerciseRules: { 'side-plank': { ready: true } } }
    expect(permitted(ex('side-plank'), prefs, [])).toBe(false)
    expect(permitted(ex('side-plank'), prefs, logs)).toBe(true)
  })
  it('respects restrictions, equipment, recovery and member boundaries', () => {
    expect(permitted(ex('dumbbell-floor-press'), defaultPreferences)).toBe(false)
    const prefs = { ...defaultPreferences, limitedPatterns: ['horizontal-push' as const] }
    expect(generateTrainingProgram(prefs, [], 'you','test',date).program!.weeks[0]!.sessions.flatMap(p => p.exercises).some(e => e.details?.pattern === 'horizontal-push')).toBe(false)
    expect(needsStrengthRecovery([log(17)], 'you', date)).toBe(true)
    expect(needsStrengthRecovery([{ ...log(17), memberId: 'wife' }], 'you', date)).toBe(false)

  })
  it('preserves old preferences and history without mutating them', () => {
    expect(readPreferences({ minutes: 25, level: 'starting' }).minutes).toBe(25)
    const old = [{ ...log(8), workoutId: 'strength-a', execution: undefined }]
    const before = JSON.stringify(old)
    generateTrainingProgram(defaultPreferences, old, 'you','test', date)
    expect(JSON.stringify(old)).toBe(before)
    expect(trainingStage(old, 'you', date)).toBe(0)
  })
  it('has unique IDs, complete metadata and a visual or demonstration for every movement', () => {
    expect(new Set(exerciseLibrary.map(e => e.id)).size).toBe(exerciseLibrary.length)
    for (const e of exerciseLibrary) {
      expect(e.details?.steps.length, e.id).toBeGreaterThan(0)
      expect(exerciseFrames(e.id).length > 0, e.id).toBe(true)
    }
  })
})
