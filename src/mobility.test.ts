import { describe, expect, it } from 'vitest'
import { catalogById } from './catalog'
import { exerciseFrames } from './exerciseMedia'
import { generateMobility, mobilityAlternatives, mobilityMovements, routineIds, type MobilityLog } from './mobility'
import { defaultPreferences, permitted, type TrainingPreferences } from './training'

const prefs: TrainingPreferences = { ...defaultPreferences, level:'starting', equipment:['step','dumbbells','bench','band','anchor'] }

describe('mobility routines', () => {
  it.each(routineIds)('builds %s with reviewed, illustrated moves inside the time budget', type => {
    const routine = generateMobility(type,{minutes:10},prefs)
    expect(routine.steps.length).toBeGreaterThan(0)
    expect((routine.preparationSeconds ?? 0) + routine.steps.reduce((seconds,step) => seconds + step.seconds,0)).toBeLessThanOrEqual(600)
    for (const {exercise} of routine.steps) {
      expect(permitted(exercise,prefs)).toBe(true)
      expect(catalogById.get(exercise.id)?.review).toBe('curated')
      expect(!!exerciseFrames(exercise.id).length || !!exercise.demonstration).toBe(true)
    }
  })

  it('isolates region and movement filters, and reports missing neck coverage', () => {
    const feet = generateMobility('full',{minutes:5,regions:['feet'],mode:'dynamic'},prefs)
    expect(feet.steps.map(step => step.exercise.id)).toEqual(['ankle-rocks'])
    expect(feet.steps[0]).toMatchObject({unit:'reps',perSide:true})
    const neck = generateMobility('full',{minutes:5,regions:['neck']},prefs)
    expect(neck.steps).toEqual([])
    expect(neck.uncovered).toEqual(['neck'])
    expect(generateMobility('full',{minutes:5,regions:[]},prefs).steps).toEqual([])
  })

  it('leaves out static work before training and respects limitations, exclusions and supports', () => {
    const setup = { ...prefs, excludedExerciseIds:['ankle-rocks'], limitedAreas:['wrists' as const] }
    const result = generateMobility('full',{minutes:10,timing:'before',equipment:[],support:[]},setup)
    expect(result.steps.length).toBeGreaterThan(0)
    expect(result.steps.every(step => ['dynamic','active','coordination'].includes(step.mode) && step.exercise.id !== 'ankle-rocks')).toBe(true)
    expect(result.steps.every(step => !step.support && !catalogById.get(step.exercise.id)?.local?.requires.length)).toBe(true)
    expect(generateMobility('wrists',{minutes:8},setup).steps).toEqual([])
    expect(generateMobility('full',{minutes:8},{...prefs,painReported:true}).steps).toEqual([])
  })

  it('avoids extra strength work after a scheduled strength session and uses timed per-side holds', () => {
    const scheduled = { id:'test',title:'Strength',kind:'strength' as const,duration:30,focus:'Test',exercises:[],day:1 }
    const routine = generateMobility('full',{minutes:15,scheduled,timing:'after'},prefs)
    expect(routine.steps.every(step => step.mode !== 'strength' && step.mode !== 'stability')).toBe(true)
    const wrists = generateMobility('evening',{minutes:5,regions:['wrists']},prefs)
    expect(wrists.steps).toHaveLength(2)
    expect(generateMobility('evening',{minutes:12},prefs).preparationSeconds).toBe(300)
    expect(generateMobility('evening',{minutes:12,timing:'after'},prefs).preparationSeconds).toBe(0)
    expect(wrists.steps.every(step => step.unit === 'seconds' && step.perSide && step.seconds >= 2 * step.amount)).toBe(true)
  })

  it('offers reviewed substitutes with matching movement type and no additional time', () => {
    const options = {minutes:3,regions:['hips' as const]}
    const routine = generateMobility('evening',options,prefs)
    const selected = routine.steps[0]!
    const alternatives = mobilityAlternatives(selected,routine,options,prefs,[])
    expect(alternatives.length).toBeGreaterThan(0)
    for (const alternative of alternatives) {
      expect(alternative.mode).toBe('static')
      expect(alternative.seconds).toBeLessThanOrEqual(selected.seconds)
      expect(mobilityMovements[alternative.exercise.id]?.regions).toContain('hips')
      expect(routine.steps.some(item => item.exercise.id === alternative.exercise.id)).toBe(false)
    }
  })

  it('uses history to vary a short targeted routine without mutating past logs', () => {
    const options = {minutes:3,regions:['hips' as const],today:new Date(2026,11,30)}
    const first = generateMobility('evening',options,prefs)
    const history: MobilityLog[] = [{id:'1',type:'evening',day:'2026-12-29',minutes:first.minutes,regions:first.regions,
      exerciseIds:first.steps.map(step => step.exercise.id),completedAt:'2026-12-29T22:00:00Z'}]
    const before = JSON.stringify(history)
    const later = generateMobility('evening',{...options,history},prefs)
    expect(later.steps.map(step => step.exercise.id)).not.toEqual(history[0]?.exerciseIds)
    expect(JSON.stringify(history)).toBe(before)
  })
})
