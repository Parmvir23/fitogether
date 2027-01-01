import { describe, expect, it } from 'vitest'
import { catalogById } from './catalog'
import { defaultPreferences, permitted, type TrainingPreferences } from './training'
import { generateTrainingProgram, validateTrainingProgram } from './trainingProgram'
import { planMinutes, scheduleSessions } from './sessionPlanning'

const equipped: TrainingPreferences = {
  ...defaultPreferences, equipment: ['dumbbells','band','anchor','bench','step'], minutes: 40,
}
const generate = (overrides: Partial<TrainingPreferences> = {}) =>
  generateTrainingProgram({ ...equipped, ...overrides }, [], 'you', 'qa', new Date(2026,11,28))

describe('split and prescription rules', () => {
  it.each([
    ['full', [1,3,5], ['full','full','full']],
    ['upperLower', [2,3,5,6], ['upper','lower','upper','lower']],
    ['ppl', [2,3,4], ['push','pull','legs']],
    ['hybrid', [1,3,5], ['full','conditioning','full']],
  ] as const)('builds %s on the selected days', (split, days, types) => {
    const result = generate({ split, trainingDays:[...days], weeklyFrequency:days.length })
    expect(result.errors).toEqual([])
    expect(result.program?.weeks[0]?.sessions.map(s => s.sessionType)).toEqual(types)
    expect(result.program?.weeks[0]?.sessions.map(s => s.day)).toEqual(days)
  })

  it('honors custom days and checks recovery across the week boundary', () => {
    expect(scheduleSessions({ ...equipped, split:'custom', trainingDays:[0,1], customDays:{0:'full',1:'upper'} }).error).toMatch(/back to back/)
    const result = generate({ split:'custom', trainingDays:[0,1], weeklyFrequency:2, customDays:{0:'lower',1:'upper'} })
    expect(result.errors).toEqual([])
    expect(result.program?.weeks[0]?.sessions.map(s => s.sessionType)).toEqual(['upper','lower'])
  })

  it.each(['strength','muscle','general','healthy-aging','mobility','balance','cardio'] as const)('generates eligible, in-budget training for %s', primaryGoal => {
    const prefs: TrainingPreferences = { ...equipped, primaryGoal, level:'starting' }
    const result = generate(prefs)
    expect(result.errors).toEqual([])
    const program = result.program!
    expect(validateTrainingProgram(program,prefs)).toEqual([])
    for (const session of program.weeks.flatMap(w => w.sessions)) {
      const all = [...session.exercises, ...session.optionalExercises ?? []]
      expect(planMinutes(all)).toBeLessThanOrEqual(prefs.minutes)
      expect(all.every(e => catalogById.get(e.id)?.review === 'curated' && permitted(e,prefs))).toBe(true)
    }
    expect(Object.values(program.weeklyVolume ?? {}).some(sets => sets > 0)).toBe(true)
  })

  it('uses different effort targets for experienced and starting home lifters', () => {
    const experienced = generate({ primaryGoal:'strength', level:'experienced', location:'home', minutes:45 }).program!
    const starting = generate({ primaryGoal:'strength', level:'starting', location:'home', minutes:45 }).program!
    expect(experienced.weeks[0]?.sessions[0]?.exercises[0]?.prescription).toContain('5–8')
    expect(experienced.weeks[0]?.sessions[0]?.exercises[0]?.loadGuide).toContain('2 clean reps')
    expect(starting.weeks[0]?.sessions[0]?.exercises[0]?.loadGuide).toContain('4 clean reps')
  })

  it('refuses short budgets and a pull split without pulling equipment', () => {
    expect(generate({ minutes:10 }).errors[0]).toMatch(/needs at least/)
    expect(generate({ split:'ppl', equipment:[] }).errors[0]).toMatch(/Pull/)
  })

  it('builds five starting bodyweight days while reporting missing pull coverage', () => {
    const prefs = { ...defaultPreferences, equipment: [], minutes:30, level:'starting' as const,
      weeklyFrequency:5, trainingDays:[1,3,5,2,4] }
    const result = generateTrainingProgram(prefs, [], 'you', 'qa', new Date(2026,11,28,12))
    expect(result.errors).toEqual([])
    expect(result.program?.weeks[0]?.sessions.map(session => session.day)).toEqual([1,2,3,4,5])
    const upper = result.program?.weeks[0]?.sessions.find(session => session.sessionType === 'upper')
    expect(upper?.exercises.some(exercise => exercise.id === 'prone-w-raise')).toBe(true)
    expect(result.warnings.join(' ')).toContain('leave out rows and pulldowns')
    expect(validateTrainingProgram(result.program!, prefs)).toEqual([])
  })

  it('keeps five consecutive Wednesday through Sunday sessions with alternating strength groups', () => {
    const days = [3,4,5,6,0]
    const result = generate({ split:'upperLower', trainingDays:days, weeklyFrequency:5, equipment:[] })
    expect(result.errors).toEqual([])
    expect(result.program?.weeks[0]?.sessions.map(session => [session.day, session.sessionType]))
      .toEqual(days.map((day, index) => [day, index % 2 ? 'lower' : 'upper']))
    const conflict = generate({ split:'full', trainingDays:days, weeklyFrequency:5 }).errors[0]
    expect(conflict).toMatch(/Wednesday .* Thursday .*same muscles back to back/)
    expect(conflict).toContain('Recommended or Upper / lower')
  })

  it('excludes imported movements with missing reviewed metadata', () => {
    const imported = catalogById.get('oei-banded-glute-bridge')!
    expect(imported.review).toBe('imported')
    expect(permitted({ ...generate().program!.weeks[0]!.sessions[0]!.exercises[0]!, id: imported.id }, equipped)).toBe(false)
  })
})
