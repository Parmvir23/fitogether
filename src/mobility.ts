import { catalogById } from './catalog'
import { exerciseFrames } from './exerciseMedia'
import { availableEquipment, permitted, type Equipment, type TrainingPreferences } from './training'
import type { Exercise, WorkoutLog, WorkoutPlan } from './domain'

export const regionLabels = {
  hips:'Hips', knees:'Knees', ankles:'Ankles', feet:'Feet', thoracic:'Thoracic spine',
  back:'Back', shoulders:'Shoulders', wrists:'Wrists', hands:'Hands', neck:'Neck', core:'Core',
} as const
export type Region = keyof typeof regionLabels
export const regionOptions = Object.keys(regionLabels) as Region[]

export const movementModes = {
  dynamic:'Dynamic mobility', static:'Static stretching', active:'Active range of motion',
  strength:'Strength through range', stability:'Joint stability', balance:'Balance', coordination:'Coordination',
} as const
export type MovementMode = keyof typeof movementModes
const allModes = Object.keys(movementModes) as MovementMode[]

type Routine = { name:string; description:string; regions:readonly Region[]; modes:readonly MovementMode[]; minutes:number }
export const mobilityRoutines = {
  morning: { name:'Morning Reset', description:'Easy, dynamic movement to start the day or warm up.', regions:['hips','knees','ankles','feet','thoracic','back','shoulders'], modes:['dynamic','active','coordination'], minutes:10 },
  evening: { name:'Evening Unwind', description:'Gentle preparation followed by comfortable stretches.', regions:['hips','ankles','feet','back','shoulders','wrists'], modes:['static'], minutes:12 },
  full: { name:'Full Body Mobility', description:'Move through the hips, ankles, spine and shoulders.', regions:regionOptions, modes:allModes, minutes:15 },
  hips: { name:'Hips and Lower Body', description:'Controlled movement through the hips and knees.', regions:['hips','knees'], modes:['dynamic','active','static','strength','stability'], minutes:10 },
  spine: { name:'Spine and Shoulders', description:'Upper back rotation and shoulder control.', regions:['thoracic','back','shoulders','neck'], modes:['dynamic','active','static','stability'], minutes:10 },
  ankles: { name:'Feet and Ankles', description:'Ankle range, toe lifts and calf work.', regions:['ankles','feet'], modes:['dynamic','active','static','strength','balance'], minutes:8 },
  wrists: { name:'Wrists and Hands', description:'Forearm and wrist movement and stretches.', regions:['wrists','hands'], modes:['static','active','strength'], minutes:5 },
  core: { name:'Core and Stability', description:'Practise keeping your trunk steady while you move.', regions:['core','back','hips','shoulders'], modes:['stability','active','strength'], minutes:10 },
  balance: { name:'Balance and Coordination', description:'Practise weight shifts and controlled steps.', regions:['hips','knees','ankles','feet','core'], modes:['balance','coordination','stability'], minutes:10 },
} as const satisfies Record<string,Routine>
export type MobilityType = keyof typeof mobilityRoutines
export const routineIds = Object.keys(mobilityRoutines) as MobilityType[]
export type MobilityFeedback = 'easy' | 'comfortable' | 'challenging'
export type Support = 'wall' | 'chair' | 'rail'

type Movement = { mode: MovementMode; regions: readonly Region[]; perSide?: boolean; supported?: Support; experienced?: boolean }
export const mobilityMovements: Record<string, Movement> = {
  'ankle-rocks': {mode:'dynamic',regions:['ankles','feet','knees'],perSide:true},
  'thoracic-rotations': {mode:'dynamic',regions:['thoracic','back','shoulders'],perSide:true},
  'cat-cow': {mode:'active',regions:['back','thoracic']},
  'bodyweight-good-mornings': {mode:'dynamic',regions:['hips']},
  'scap-push-ups': {mode:'active',regions:['shoulders','thoracic'],experienced:true},
  'prone-w-raise': {mode:'active',regions:['shoulders','thoracic']},
  'step-jack': {mode:'coordination',regions:['ankles','feet','shoulders','hips']},
  'figure-four-stretch': {mode:'static',regions:['hips'],perSide:true},
  'kneeling-hip-flexor-stretch': {mode:'static',regions:['hips'],perSide:true},
  'ninety-ninety-hip-stretch': {mode:'static',regions:['hips'],perSide:true},
  'standing-calf-stretch': {mode:'static',regions:['ankles','feet'],perSide:true,supported:'wall'},
  'child-pose': {mode:'static',regions:['back','shoulders','hips']},
  'wrist-extensor-stretch': {mode:'static',regions:['wrists'],perSide:true},
  'wrist-flexor-stretch': {mode:'static',regions:['wrists'],perSide:true},
  'dumbbell-wrist-curl': {mode:'strength',regions:['wrists']},
  'dumbbell-reverse-wrist-curl': {mode:'strength',regions:['wrists']},
  'wall-tibialis-raise': {mode:'strength',regions:['feet','ankles'],supported:'wall'},
  'calf-raises': {mode:'strength',regions:['ankles','feet'],supported:'rail'},
  'box-squat': {mode:'strength',regions:['knees','hips'],supported:'chair'},
  'bodyweight-squat': {mode:'strength',regions:['knees','hips']},
  'step-down': {mode:'balance',regions:['knees','ankles','hips'],perSide:true,supported:'rail'},
  'single-leg-rdl': {mode:'balance',regions:['hips','ankles'],perSide:true,experienced:true},
  'glute-bridge': {mode:'strength',regions:['hips']},
  'side-lying-leg-raise': {mode:'stability',regions:['hips'],perSide:true},
  'bird-dog': {mode:'stability',regions:['core','back','hips'],perSide:true},
  'dead-bug': {mode:'stability',regions:['core','back'],perSide:true},
  'knee-side-plank': {mode:'stability',regions:['core'],perSide:true},
  'side-plank': {mode:'stability',regions:['core'],perSide:true,experienced:true},
  'band-pallof-press': {mode:'stability',regions:['core'],perSide:true},
  'band-external-rotation': {mode:'stability',regions:['shoulders'],perSide:true},
}
const foundations = new Set(['ankle-rocks','thoracic-rotations','cat-cow','box-squat','step-jack','bird-dog','wrist-extensor-stretch'])
const modeOrder: MovementMode[] = ['dynamic','active','coordination','balance','strength','stability','static']

export interface MobilityStep {
  exercise: Exercise
  mode: MovementMode
  unit: 'reps' | 'seconds'
  amount: number
  perSide: boolean
  seconds: number
  support?: Support
}
export interface MobilitySession {
  type: MobilityType; minutes: number; regions: Region[]; steps: MobilityStep[]
  uncovered: Region[]; preparationSeconds?: number; feedback?: MobilityFeedback
}
export interface MobilityLog {
  id: string; type: MobilityType; day: string; minutes: number; regions: string[]; exerciseIds: string[]; completedAt: string
  feedback?: MobilityFeedback
}
export interface MobilityOptions {
  minutes: number; regions?: Region[]; mode?: MovementMode; equipment?: Equipment[]; support?: Support[]
  timing?: 'standalone' | 'before' | 'after'; scheduled?: WorkoutPlan; history?: MobilityLog[]; today?: Date
}

export function localDay(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`
}

export function stepLabel(step: MobilityStep) {
  return `${step.amount} ${step.unit === 'seconds' ? 'sec' : 'reps'}${step.perSide ? ' per side' : ''}`
}

function toStep(exercise: Exercise, movement: Movement, prefs: TrainingPreferences): MobilityStep {
  const unit = movement.mode === 'static' || exercise.trackingUnit === 'seconds' ? 'seconds' : 'reps'
  const amount = unit === 'seconds' ? (prefs.level === 'starting' ? 15 : 25) : (prefs.level === 'starting' ? 4 : 6)
  return { exercise, mode:movement.mode, unit, amount, perSide:!!movement.perSide, support:movement.supported,
    seconds:amount * (unit === 'seconds' ? 1 : 4) * (movement.perSide ? 2 : 1) + 12 }
}

function candidates(type: MobilityType, options: MobilityOptions, prefs: TrainingPreferences, logs: WorkoutLog[]) {
  const routine: Routine = mobilityRoutines[type]
  const regions = options.regions ?? routine.regions
  const equipment = availableEquipment(prefs).filter(item => options.equipment?.includes(item) ?? true)
  const support = options.support ?? ['wall','chair','rail']
  const sessionPrefs = { ...prefs, equipment, equipmentItems:[] }
  return Object.entries(mobilityMovements).flatMap(([id, movement]) => {
    const item = catalogById.get(id)
    if (!item?.local || (!exerciseFrames(id).length && !item.demonstration) || !permitted(item.local,sessionPrefs,logs)) return []
    if ((movement.experienced && prefs.level === 'starting') || (movement.supported && !support.includes(movement.supported))) return []
    if (!movement.regions.some(region => regions.includes(region)) || !routine.modes.includes(movement.mode)) return []
    if (options.mode && options.mode !== movement.mode) return []
    if (options.timing === 'before' && !['dynamic','active','coordination'].includes(movement.mode)) return []
    if (options.scheduled?.kind === 'strength' && options.timing !== 'standalone' && movement.mode === 'strength') return []
    if (options.timing === 'after' && options.scheduled?.kind === 'strength' && movement.mode === 'stability') return []
    return [toStep(item.local,movement,prefs)]
  })
}

export function generateMobility(type: MobilityType, options: MobilityOptions, prefs: TrainingPreferences, logs: WorkoutLog[] = []): MobilitySession {
  const regions = [...new Set(options.regions ?? mobilityRoutines[type].regions)]
  const previous = [...options.history ?? []].filter(log => log.day !== localDay(options.today)).sort((a,b) => b.completedAt.localeCompare(a.completedAt)).slice(0,3)
  const pool = candidates(type,options,prefs,logs)
  const budget = Math.min(30,Math.max(3,options.minutes)) * 60
  const uncovered = regions.filter(region => !pool.some(step => mobilityMovements[step.exercise.id]!.regions.includes(region)))
  const picked: MobilityStep[] = []
  const represented = new Set<Region>()
  const preparationSeconds = type === 'evening' && options.timing !== 'after' && budget >= 480 ? (budget >= 600 ? 300 : 120) : 0
  let remaining = budget - preparationSeconds
  const maxSteps = Math.min(14, Math.max(2, Math.round(budget / 105) + 1))
  while (pool.length && picked.length < maxSteps) {
    const score = (step: MobilityStep) => {
      const id = step.exercise.id
      const rule = prefs.exerciseRules[id]
      const definition = mobilityMovements[id]!
      return definition.regions.filter(region => regions.includes(region) && !represented.has(region)).length * 5 +
        Number(!!rule?.favorite) * 4 +
        Number(pool.some(other => prefs.exerciseRules[other.exercise.id]?.replacementId === id)) * 3 + Number(foundations.has(id)) * 2 +
        Number(prefs.level === 'starting' && !!definition.supported) * 2 -
        previous.filter(log => log.exerciseIds.includes(id)).length * (foundations.has(id) ? 1 : 3)
    }
    pool.sort((a,b) => score(b) - score(a))
    const step = pool.shift()!
    if (step.seconds > remaining) continue
    picked.push(step)
    mobilityMovements[step.exercise.id]!.regions.forEach(region => represented.add(region))
    remaining -= step.seconds
  }
  const steps = picked.sort((a,b) => modeOrder.indexOf(a.mode) - modeOrder.indexOf(b.mode))
  return { type, minutes:steps.length ? Math.ceil((budget - remaining) / 60) : 0, regions, steps, uncovered,
    preparationSeconds:steps.length ? preparationSeconds : 0 }
}

export function mobilityAlternatives(step: MobilityStep, session: MobilitySession, options: MobilityOptions, prefs: TrainingPreferences, logs: WorkoutLog[]) {
  const ids = new Set(session.steps.map(item => item.exercise.id))
  const regions = mobilityMovements[step.exercise.id]!.regions.filter(region => session.regions.includes(region))
  return candidates(session.type,{...options,regions,mode:step.mode},prefs,logs).filter(candidate =>
    !ids.has(candidate.exercise.id) && candidate.seconds <= step.seconds)
}
