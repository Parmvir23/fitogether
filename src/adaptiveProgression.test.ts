import { describe,expect,it } from 'vitest'
import { applyAdjustment, buildRevision, buildTrainingReview, defaultProgression, programForDate } from './adaptiveProgression'
import { catalogById } from './catalog'
import type { Exercise, WorkoutLog } from './domain'
import { publishLocalRevision, writeLocalPrograms } from './programStore'
import { defaultPreferences, type TrainingPreferences } from './training'
import { copyProgramDraft, generateTrainingProgram, programWeekPlans, type TrainingProgram } from './trainingProgram'
import { newMovement, type MovementResult } from './workoutPerformance'

const now = new Date(2026,11,18,12)
const prefs: TrainingPreferences = {...defaultPreferences,trainingDays:[1,3],weeklyFrequency:2,equipment:['dumbbells','band','step'],minutes:40}
const loadSettings = {...defaultProgression,weights:[10,11,15,20],bands:['Yellow','Red']}
function fixture(exerciseId = 'goblet-squat', prescription = '2 × 8–12 reps') {
  const base = generateTrainingProgram(prefs,[],'you','review-test',new Date(2026,11,14,12)).program!
  const exercise: Exercise = {...catalogById.get(exerciseId)!.local!,prescription,plannedSeconds:240,workSets:2}
  const others = ['glute-bridge','wall-push-up'].filter(id=>id !== exerciseId)
  const program: TrainingProgram = {...base,status:'active',weeks:base.weeks.map(week => ({
    ...week,sessions:week.sessions.map(session => ({...session,optionalExercises:[],exercises:[exercise,...others.map(id=>({
      ...catalogById.get(id)!.local!,prescription:'2 × 8–12 reps',plannedSeconds:240,workSets:2,
    }))]})),
  }))}
  const logs = [1,3].map(day => {
    const date = new Date(2026,11,14+day-1,12)
    const plan = programWeekPlans(program,date)[day]!
    const movements: MovementResult[] = plan.exercises.map(item => {
      const movement = newMovement(item)
      return {...movement,resolved:true,sets:movement.sets.map(set=>({...set,status:'completed',amount:movement.target.max ?? 20,
        right:movement.target.perSide ? movement.target.max ?? 20 : undefined,controlled:true,sensation:'none',rir:3,
        weight:set.resistance==='weight' ? 10 : undefined,band:set.resistance==='band' ? 'Yellow' : undefined,
      }))}
    })
    return {id:`log-${day}`,memberId:'you',programId:program.id,programVersion:1,workoutId:plan.id,completedAt:date.toISOString(),
      workoutKind:'strength',execution:{version:1,plan,movements,sensation:'none'}} satisfies WorkoutLog
  })
  return {program,logs,exercise}
}
const evaluate = (program: TrainingProgram,logs: WorkoutLog[],settings = loadSettings,profile = prefs, date = now) =>
  buildTrainingReview(program,[program],logs,'you',profile,settings,date)
const chosen = (program: TrainingProgram, logs:WorkoutLog[], id:string,settings = loadSettings, profile = prefs, date = now) =>
  evaluate(program,logs,settings,profile,date).decisions.find(decision=>decision.exercise.id===id)!

describe('performance-based review', () => {
  it('uses two comparable top-range sessions and the next small weight increment', () => {
    const {program,logs,exercise} = fixture()
    const decision = chosen(program,logs,exercise.id)
    expect(decision.action).toBe('progress')
    expect(decision.options).toEqual([{field:'weight',value:11,unit:'lb'}])
    expect(chosen(program,logs,exercise.id,{...loadSettings,weights:[10,15]}).action).toBe('maintain')
    expect(chosen(program,logs,exercise.id,{...loadSettings,pace:'conservative'}).action).toBe('maintain')
  })

  it('preserves a double-progression range until the top is reached and resets it when adding weight', () => {
    const {exercise} = fixture()
    const raised = applyAdjustment(exercise,{field:'amount',unit:'reps',value:10},prefs)
    expect(raised.prescription).toBe('2 × 10–12 reps')
    const increased = applyAdjustment(raised,{field:'weight',value:11,unit:'lb'},prefs)
    expect(increased.prescription).toBe('2 × 8–12 reps')
    expect(increased.progressionTarget?.load).toEqual({value:11,unit:'lb'})
  })

  it.each(['missing','incomplete','pain','effort','unilateral'] as const)('handles %s feedback without increasing load', condition => {
    const {program,logs,exercise} = condition === 'unilateral' ? fixture('dumbbell-reverse-lunge','2 × 8–12 reps each side') : fixture()
    for (const log of logs) {
      const set = log.execution.movements[0]!.sets[0]!
      if (condition === 'missing') Object.assign(set,{rir:undefined,effort:undefined})
      if (condition === 'incomplete') set.status = 'skipped'
      if (condition === 'pain') set.sensation = 'pain'
      if (condition === 'effort') set.rir = 0
      if (condition === 'unilateral') set.right = 5
    }
    const decision = chosen(program,logs,exercise.id)
    expect(decision.action).toBe(condition === 'pain' ? 'review' : condition === 'effort' ? 'regress' : 'maintain')
    expect(decision.options.some(change=>change.field==='weight')).toBe(false)
  })

  it('does not count duplicate, missed, or other-user workouts as repeated evidence', () => {
    const {program,logs,exercise} = fixture()
    const duplicate = {...logs[0]!,id:'retry'}
    expect(chosen(program,[logs[0]!,duplicate],exercise.id).action).toBe('maintain')
    expect(chosen(program,logs.map(log=>({...log,memberId:'wife'})),exercise.id).action).toBe('maintain')
    expect(chosen(program,logs,exercise.id,loadSettings,prefs,new Date(2026,11,25,12)).action).toBe('maintain')
  })

  it('uses bands as ordered increments and lengthens controlled holds without adding sets', () => {
    const band = fixture('band-row')
    expect(chosen(band.program,band.logs,band.exercise.id).options).toEqual([{field:'band',value:'Red'}])
    const hold = fixture('knee-side-plank','2 × 20 sec each side')
    expect(chosen(hold.program,hold.logs,hold.exercise.id).options).toEqual([{field:'amount',value:25,unit:'seconds'}])
  })

  it('can adopt a consistently logged carry distance without increasing the load', () => {
    const carry = fixture('suitcase-carry','2 × 20 sec each side')
    for (const log of carry.logs) {
      for (const set of log.execution.movements[0]!.sets) {
        set.unit = 'metres'
        set.amount = 18
        set.right = 20
      }
    }
    const option = chosen(carry.program,carry.logs,carry.exercise.id).options[0]
    expect(option).toEqual({field:'amount',unit:'metres',value:18,load:{value:10,unit:'lb'}})
    expect(applyAdjustment(carry.exercise,option!,prefs).prescription).toBe('2 × 18 metres each side')
  })

  it('extends a conditioning work interval without changing rounds or rest', () => {
    const intervals = fixture('step-jack','4 rounds · 20 sec brisk / 40 sec easy')
    const option = chosen(intervals.program,intervals.logs,intervals.exercise.id).options[0]
    expect(option).toEqual({field:'amount',unit:'seconds',value:25})
    expect(applyAdjustment(intervals.exercise,option!,prefs).prescription).toBe('4 rounds · 25 sec brisk / 40 sec easy')
  })

  it('keeps substitutions separate from evidence for the original', () => {
    const {program,logs,exercise} = fixture()
    const first = logs[1]!.execution.movements[0]!
    first.exercise = catalogById.get('bodyweight-squat')!.local!
    expect(chosen(program,logs,exercise.id).action).toBe('substitute')
    expect(chosen(program,logs,exercise.id).options[0]).toEqual({field:'variation',value:'bodyweight-squat'})
  })

  it('applies a repeatable revision to future plans and preserves past prescriptions and version metadata', () => {
    const {program,logs,exercise} = fixture()
    const review = evaluate(program,logs)
    const selected = {[exercise.id]:{field:'weight',value:11,unit:'lb'} as const}
    const before = JSON.stringify(logs)
    const revised = buildRevision(program,review,selected,prefs,logs,now)
    expect(revised).toEqual(buildRevision(program,review,selected,prefs,logs,now))
    expect(revised.revision?.effectiveOn).toBe('2026-12-21')
    expect(programForDate(revised,[program],now)?.id).toBe(program.id)
    expect(programForDate(revised,[program],new Date(2026,11,21,12))?.id).toBe(revised.id)
    expect(JSON.stringify(logs)).toBe(before)
    expect(()=>buildRevision(program,review,{[exercise.id]:{field:'weight',value:99,unit:'lb'}},prefs,logs,now)).toThrow()
    writeLocalPrograms('you',[program])
    expect(publishLocalRevision('you',program.id,revised)).toEqual(publishLocalRevision('you',program.id,revised))
    expect(()=>publishLocalRevision('you',program.id,copyProgramDraft(revised,'stale',2))).toThrow()
    const undo = buildRevision(revised,review,{},prefs,logs,now,program)
    expect(undo.revision?.kind).toBe('undo')
    expect(undo.weeks[0]?.sessions[0]?.exercises[0]?.progressionTarget).toBeUndefined()
  })
})
