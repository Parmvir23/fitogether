import { describe, expect, it } from 'vitest'
import type { WorkoutLog } from './domain'
import { availableQuestXp, gameProgress } from './game'
import { copyProgramDraft, generateTrainingProgram, matchesTrainingDays, programWeekPlans, validateTrainingProgram } from './trainingProgram'
import { defaultPreferences, permitted, readPreferences, type TrainingPreferences } from './training'

const opening = new Date(2026,11,29,12)
const prefs: TrainingPreferences = {...defaultPreferences, equipment:['dumbbells','band','anchor'], minutes:40}

describe('training integration', () => {
  it('projects actual program weeks and does not paint training before its opening week', () => {
    const program = generateTrainingProgram(prefs,[],'you','integration',opening).program!
    program.weeks[1]!.sessions[0] = {...program.weeks[1]!.sessions[0]!,title:'Week two session'}
    expect(programWeekPlans(program,new Date(2026,11,22,12)).every(day => day.exercises.length === 0)).toBe(true)
    expect(programWeekPlans(program,new Date(2026,11,28,12))[1]?.title).toBe('Full-body strength')
    expect(programWeekPlans(program,new Date(2027,0,4,12))[1]).toMatchObject({
      title:'Week two session',id:'training-2027-01-04-1',programId:program.id,programVersion:program.version,
    })
  })

  it('uses logged kind for XP and preserves fallback scoring for historical IDs', () => {
    const date = new Date(2026,11,29,12)
    const record: WorkoutLog = { id:'new', memberId:'you',workoutId:'training-2026-12-28-2',completedAt:date.toISOString(),workoutKind:'strength' }
    expect(availableQuestXp(record.workoutId,[],date,'strength')).toBe(50)
    expect(gameProgress([record],date).xp).toBe(50)
    expect(gameProgress([{...record,workoutKind:undefined}],date).xp).toBe(45)
    expect(gameProgress([{...record,workoutKind:'balance'}],date).xp).toBe(35)
  })

  it('keeps badge tiers tied to their criteria and unlocks all categories from qualifying history', () => {
    const empty = gameProgress([], opening).achievements
    expect(empty).toHaveLength(25)
    expect(empty.every(badge => badge.current < badge.goal)).toBe(true)
    const kinds = ['strength', 'cardio', 'mobility', 'recovery'] as const
    const logs: WorkoutLog[] = Array.from({ length: 100 }, (_, index) => ({
      id: String(index), memberId: 'you', workoutId: 'badge-fixture',
      workoutKind: kinds[index % kinds.length],
      completedAt: new Date(2026, 11, 29 - index, 10).toISOString(),
      exerciseIds: [`movement-${index % 12}`],
      performance: [{ exerciseId: `movement-${index % 12}`, sets: 1, unit: 'reps', weightUnit: 'lb' }],
    }))
    const firstFifty = gameProgress(logs.slice(0, 50), opening).achievements
    expect(firstFifty.find(badge => badge.id === 'days-fifty')).toMatchObject({ current: 50, goal: 50, rarity: 'epic' })
    expect(firstFifty.find(badge => badge.id === 'days-hundred')).toMatchObject({ current: 50, goal: 100, rarity: 'legendary' })
    expect(firstFifty.find(badge => badge.id === 'moves-twelve')?.rarity).toBe('milestone')
    expect(gameProgress(logs, opening).achievements.every(badge => badge.current >= badge.goal)).toBe(true)
  })

  it('carries reviewed replacement preferences into the active generator without bypassing exclusions', () => {
    const rules = { 'goblet-squat': {replacementId:'bodyweight-squat'} }
    const get = (settings: TrainingPreferences) => generateTrainingProgram(settings,[],'you','integration',opening).program!.weeks[0]!.sessions
    expect(get({...prefs,exerciseRules:rules})[0]!.exercises[0]?.id).toBe('bodyweight-squat')
    expect(get({...prefs,exerciseRules:rules,excludedExerciseIds:['bodyweight-squat']})[0]!.exercises[0]?.id).toBe('goblet-squat')
  })

  it('keeps revised program snapshots independent and validates settings changes', () => {
    const original = generateTrainingProgram(prefs,[],'you','integration',opening).program!
    const revised = copyProgramDraft(original,'revised',2)
    expect(revised.weeks[0]!.sessions[0]).toMatchObject({programId:'revised',programVersion:2})
    expect(original.weeks[0]!.sessions[0]?.programId).toBe(original.id)
    expect(validateTrainingProgram(original,{...prefs,primaryGoal:'muscle'})).toContain('The saved program uses a different goal or experience level.')
  })

  it('gives the same draft ID before and after a saved settings round trip', () => {
    const original = generateTrainingProgram(prefs,[],'you','test',opening).program!
    const reloaded = generateTrainingProgram(readPreferences(JSON.parse(JSON.stringify(prefs))),[],'you','test',opening).program!
    expect(reloaded.id).toBe(original.id)
  })

  it('keeps an older saved split while projecting the five weekdays just saved on the profile', () => {
    const active = generateTrainingProgram(prefs, [], 'you', 'integration', opening, 'fixture-profile').program!
    const saved = readPreferences(JSON.parse(JSON.stringify({
      ...defaultPreferences, level:'starting', weeklyFrequency:5, trainingDays:[5,2,1,4,3],
    })))
    expect(matchesTrainingDays(active, saved)).toBe(false)
    const preview = generateTrainingProgram(saved, [], 'you', 'integration', opening, 'fixture-profile').program!
    expect(matchesTrainingDays(preview, saved)).toBe(true)
    const plans = programWeekPlans(preview, opening)
    expect(plans.filter(plan => plan.exercises.length).map(plan => plan.day)).toEqual([1,2,3,4,5])
    expect(plans.filter(plan => !plan.exercises.length).map(plan => plan.day)).toEqual([0,6])
    expect(active.weeks[0]?.sessions.map(plan => plan.day)).toEqual([1,3,5])
  })

  it('uses a movement-focused secondary goal in a hybrid schedule', () => {
    const program = generateTrainingProgram({...prefs,split:'hybrid',secondaryGoals:['mobility']},[],'you','test',opening).program!
    expect(program.weeks[0]?.sessions.map(session => session.sessionType)).toEqual(['full','mobility','full'])
  })

  it('exercises a goal, split, equipment and experience matrix without invalid generated sessions', () => {
    let generated = 0
    let refused = 0
    for (const primaryGoal of ['general','strength','muscle','mobility','balance','cardio','healthy-aging'] as const)
      for (const level of ['starting','regular','experienced'] as const)
        for (const [split,trainingDays] of [
          ['full',[1,3,5]], ['upperLower',[2,3,5,6]], ['ppl',[2,3,4]], ['hybrid',[1,2,4,6]], ['full',[1,2,3]],
        ] as const)
          for (const equipment of [[],['band','anchor'],['dumbbells','bench','step']] as TrainingPreferences['equipment'][]) {
            const profile = {...prefs, primaryGoal,level,split,trainingDays:[...trainingDays],weeklyFrequency:trainingDays.length,equipment}
            const result = generateTrainingProgram(profile,[],'you','integration',opening)
            if (!result.program) { expect(result.errors[0]).toBeTruthy(); refused++; continue }
            generated++
            expect(validateTrainingProgram(result.program,profile,[])).toEqual([])
            for (const session of result.program.weeks[0]!.sessions) {
              expect(session.duration).toBeLessThanOrEqual(profile.minutes)
              expect(session.exercises.every(exercise => permitted(exercise,profile,[]))).toBe(true)
            }
          }
    expect(generated + refused).toBe(315)
    expect(generated).toBeGreaterThan(140)
    expect(refused).toBeGreaterThan(60)
    console.log(`Training matrix: ${generated} generated, ${refused} rejected with an explanation`)
  })
})
