import { beforeEach, describe, expect, it } from 'vitest'
import { exerciseLibrary } from './training'
import { draftKey, readDrafts, removeDraft, writeDraft } from './sessionDraft'
import { readLocalLogs, saveLocalLog } from './workoutLogStore'
import { canFinish, completedSets, getSetTarget, newMovement, newWorkoutDraft, previousComparable, readinessEvidence, reportedSymptoms, setError, targetAchievement, type MovementResult, type WorkoutDraft } from './workoutPerformance'
import type { WorkoutLog, WorkoutPlan } from './domain'

const exercise = (id: string) => exerciseLibrary.find(item => item.id === id)!
const plan = (id = 'bodyweight-squat'): WorkoutPlan => ({
  id:'training-2026-12-28-1',title:'Strength',kind:'strength',day:1,focus:'Test',duration:30,
  programId:'26b77b3a-6c9f-4b01-98ae-4d65a23e3808',programVersion:2,exercises:[exercise(id)],
})
const done = (move: MovementResult): MovementResult => ({
  ...move,resolved:true,sets:move.sets.map(set => ({
    ...set,status:'completed',amount:move.target.min ?? 20,right:move.target.perSide ? move.target.min ?? 20 : undefined,
    weight:set.resistance === 'weight' ? 12 : undefined,band:set.resistance === 'band' ? 'Green' : undefined,
    sensation:'none',controlled:true,rir:3,
  })),
})
const entry = (draft: WorkoutDraft): WorkoutLog => ({
  id:draft.id,workoutId:draft.execution.plan.id,memberId:'you',completedAt:'2026-12-28T20:00:00Z',execution:draft.execution,
})

describe('workout set results', () => {
  it('validates rep counts and keeps completion separate from minimum target achievement', () => {
    const move = done(newMovement(exercise('bodyweight-squat')))
    const set = {...move.sets[0]!,amount:3}
    expect(setError(set,move.target)).toBeUndefined()
    expect(targetAchievement(set,move.target)).toBe('below')
    expect(setError({...set,amount:2.5},move.target)).toBeTruthy()
    expect(setError({...set,amount:0},move.target)).toBeTruthy()
    expect(setError({...set,amount:Infinity},move.target)).toBeTruthy()
  })

  it('requires actual weight, band tension and both sides when applicable', () => {
    const weighted = done(newMovement(exercise('dumbbell-row')))
    const set = weighted.sets[0]!
    expect(weighted.target).toMatchObject({perSide:true,unit:'reps',resistance:'weight'})
    expect(setError(set,weighted.target)).toBeUndefined()
    expect(setError({...set,right:undefined},weighted.target)).toBeTruthy()
    expect(setError({...set,weight:undefined},weighted.target)).toBeTruthy()
    expect(setError({...set,weightUnit:'kg',weight:2.5},weighted.target)).toBeUndefined()
    const band = done(newMovement(exercise('band-row')))
    expect(setError({...band.sets[0]!,band:' '},band.target)).toBeTruthy()
    expect(setError(band.sets[0]!,band.target)).toBeUndefined()
  })

  it('supports timed holds, intervals and carry distance', () => {
    const hold = done(newMovement(exercise('knee-side-plank')))
    expect(hold.target).toMatchObject({unit:'seconds',perSide:true})
    expect(completedSets(hold)).toHaveLength(hold.target.count)
    const intervals = getSetTarget({...exercise('step-jack'),prescription:'4 rounds · 20 sec work / 40 sec easy'})
    expect(intervals).toMatchObject({count:4,unit:'seconds',min:20,restSeconds:40,perSide:false})
    const carry = done(newMovement(exercise('suitcase-carry')))
    const metres = {...carry.sets[0]!,unit:'metres' as const,amount:15.5,right:10}
    expect(setError(metres,carry.target)).toBeUndefined()
    expect(targetAchievement(metres,carry.target)).toBe('unscored')
  })

  it('rejects missing feedback, skipped sets, and reported pain as readiness evidence', () => {
    const draft = newWorkoutDraft(plan())
    const movement = done(draft.execution.movements[0]!)
    const execution = {...draft.execution,sensation:'none' as const,movements:[movement]}
    expect(readinessEvidence({...entry(draft),execution})).toBe(true)
    for (const patch of [{status:'skipped' as const},{status:'removed' as const},{rir:undefined},{controlled:undefined},{sensation:undefined},{sensation:'pain' as const}]) {
      const modified = {...movement,sets:[{...movement.sets[0]!,...patch},...movement.sets.slice(1)]}
      expect(readinessEvidence({...entry(draft),execution:{...execution,movements:[modified]}})).toBe(false)
    }
    expect(readinessEvidence({...entry(draft),execution:{...execution,sensation:undefined}})).toBe(false)
    expect(reportedSymptoms({...execution,sensation:'pain'})).toBe(true)
    expect(readinessEvidence({...entry(draft),execution:undefined,performance:[{exerciseId:'bodyweight-squat',unit:'reps',weightUnit:'lb',comfortable:true,controlled:true}]})).toBe(false)
  })

  it('saves partial work only after every movement is explicitly resolved', () => {
    const draft = newWorkoutDraft(plan())
    const move = done(draft.execution.movements[0]!)
    expect(canFinish(draft.execution)).toBe(false)
    const partial = {...move,sets:move.sets.map((set,i) => i === 0 ? set : {...set,status:'skipped' as const})}
    expect(canFinish({...draft.execution,movements:[partial]})).toBe(true)
    expect(canFinish({...draft.execution,movements:[{...partial,sets:partial.sets.map(set => ({...set,status:'skipped'}))}]})).toBe(false)
  })

  it('looks up the latest comparable exercise, side model, and unit', () => {
    const draft = newWorkoutDraft(plan('dumbbell-row'))
    const movement = done(draft.execution.movements[0]!)
    draft.execution.movements = [movement]
    const older = entry(draft)
    const newer = {...older,completedAt:'2026-12-29T20:00:00Z',execution:{...draft.execution,
      movements:[{...movement,target:{...movement.target,perSide:false}}]}}
    expect(previousComparable([older,newer],movement)?.date).toBe(older.completedAt)
  })
})

describe('drafts and completion storage', () => {
  beforeEach(() => localStorage.clear())

  it('resumes a paused timer and original prescription without crossing profile or account boundaries', () => {
    const source = plan()
    const draft = newWorkoutDraft(source)
    draft.rest = {seconds:26}
    const original = draft.execution.plan.exercises[0]!.prescription
    source.exercises = [{...source.exercises[0]!,prescription:'Changed plan'}]
    source.programVersion = 3
    const key = draftKey('family','you','owner')
    writeDraft(key,draft)
    const resumed = readDrafts(key)[0]!
    expect(resumed.rest).toEqual({seconds:26})
    expect(resumed.execution.plan.programVersion).toBe(2)
    expect(resumed.execution.plan.exercises[0]?.prescription).toBe(original)
    expect(readDrafts(draftKey('family','you','second-user'))).toHaveLength(0)
    expect(readDrafts(draftKey('family','wife','owner'))).toHaveLength(0)
    removeDraft(key,source.id)
    expect(readDrafts(key)).toHaveLength(0)
  })

  it('deduplicates even if two drafts have different UUIDs, and preserves older history', async () => {
    const draft = newWorkoutDraft(plan())
    draft.execution.movements = draft.execution.movements.map(done)
    const old = {id:'old',memberId:'you',workoutId:'legacy',completedAt:'2025-01-01T00:00:00Z'}
    localStorage.setItem('fitogether-logs',JSON.stringify([old]))
    const [first,retry] = await Promise.all([saveLocalLog(entry(draft)),saveLocalLog({...entry(draft),id:'retry'})])
    expect([first,retry].filter(result => result.created)).toHaveLength(1)
    expect(retry.record.id).toBe(first.record.id)
    expect(readLocalLogs()[0]).toEqual(old)
    expect(readLocalLogs()).toHaveLength(2)
  })
})
