import type { Exercise, WorkoutLog, WorkoutPlan } from './domain'

export type ResultUnit = 'reps' | 'seconds' | 'steps' | 'metres'
export type Resistance = 'bodyweight' | 'weight' | 'band' | 'assisted'
export type Sensation = 'none' | 'discomfort' | 'pain'
export interface SetResult {
  slot: number
  prescribed: boolean
  status: 'pending' | 'completed' | 'skipped' | 'removed'
  unit: ResultUnit
  amount?: number
  right?: number
  resistance: Resistance
  weight?: number
  weightUnit: 'lb' | 'kg'
  implements?: 1 | 2
  band?: string
  rir?: number
  effort?: number
  sensation?: Sensation
  controlled?: boolean
}
export interface SetTarget {
  count: number
  unit: ResultUnit
  min?: number
  max?: number
  perSide: boolean
  restSeconds?: number
  resistance: Resistance
  load?: {value:number;unit:'lb'|'kg'}
  band?: string
  carry?: boolean
}
export interface MovementResult {
  original: Exercise
  exercise: Exercise
  target: SetTarget
  resolved: boolean
  sets: SetResult[]
}
export interface WorkoutExecution {
  version: 1
  plan: WorkoutPlan
  movements: MovementResult[]
  sensation?: Sensation
}
export interface RestState { seconds: number; deadline?: number }
export interface WorkoutDraft {
  id: string
  execution: WorkoutExecution
  position: number
  rpe?: number
  rest?: RestState
}

function positiveInteger(value: unknown, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= max
}
function nonnegative(value: unknown, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= max
}

export function getSetTarget(exercise: Exercise): SetTarget {
  const text = exercise.prescription.toLowerCase()
  const interval = text.match(/^(\d+)\s+rounds?.*?(\d+)\s*sec.*?\/\s*(\d+)\s*sec/)
  const count = interval ? Number(interval[1]) : Number(text.match(/^(\d+)\s*[×x]/)?.[1] ?? exercise.workSets ?? 1)
  const isTimed = exercise.trackingUnit === 'seconds' || /\bsec(?:onds?)?\b/.test(text)
  const range = text.match(/[×x]\s*(\d+)(?:\s*[–-]\s*(\d+))?/)
  const override = exercise.progressionTarget
  const min = override?.amount ?? (interval ? Number(interval[2]) : range ? Number(range[1]) : undefined)
  const equipment = exercise.equipment.toLowerCase()
  const rest = exercise.duration.match(/rest\s+(\d+)(?:\s*[–-]\s*\d+)?\s*sec/i)
  return {
    count: Math.min(30, Math.max(1,count)), min, max:override?.amount ?? (range?.[2] ? Number(range[2]) : min),
    unit:override?.unit ?? (isTimed ? 'seconds' : exercise.id === 'suitcase-carry' ? 'steps' : 'reps'),
    perSide:!interval && (/each side|per side/.test(text) || exercise.details?.unilateral === true),
    restSeconds:interval ? Number(interval[3]) : rest ? Number(rest[1]) : undefined,
    resistance:override?.resistance ?? (/dumbbell|kettlebell/.test(equipment) ? 'weight' : /band/.test(equipment) ? 'band' : 'bodyweight'),
    load:override?.load, band:override?.band, carry:exercise.id === 'suitcase-carry',
  }
}

export function blankSet(target: SetTarget, slot: number, prescribed: boolean, last?: SetResult): SetResult {
  return {slot,prescribed,status:'pending',unit:target.unit,resistance:last?.resistance ?? target.resistance,
    weightUnit:last?.weightUnit ?? 'lb',weight:last?.weight,implements:last?.implements,band:last?.band}
}
export function newMovement(original: Exercise, exercise = original): MovementResult {
  const target = getSetTarget(exercise)
  return { original,exercise,target,resolved:false,sets:Array.from({length:target.count},(_,i) => blankSet(target,i+1,true)) }
}
export function newWorkoutDraft(plan: WorkoutPlan): WorkoutDraft {
  const snapshot = structuredClone(plan)
  return { id:crypto.randomUUID(),position:0,execution:{version:1,plan:snapshot,movements:snapshot.exercises.map(exercise => newMovement(exercise))} }
}

export function setError(set: SetResult, target: SetTarget): string | undefined {
  if (set.unit !== target.unit && !(target.carry && ['steps','metres','seconds'].includes(set.unit))) return 'Use a compatible unit.'
  const amountValid = (value: unknown) => set.unit === 'metres' ? nonnegative(value,10000) && value > 0
    : positiveInteger(value,set.unit === 'seconds' ? 3600 : 999)
  if (!amountValid(set.amount) || (target.perSide && !amountValid(set.right))) return 'Enter a valid result for each required side.'
  if (set.resistance === 'weight' && (!nonnegative(set.weight,1000) || set.weight === 0)) return 'Enter a weight greater than zero.'
  if (set.resistance === 'band' && (typeof set.band !== 'string' || !set.band.trim() || set.band.length > 40)) return 'Enter the band or tension used.'
  if ((set.rir !== undefined && (!nonnegative(set.rir,10) || !Number.isInteger(set.rir))) ||
      (set.effort !== undefined && !positiveInteger(set.effort,10))) return 'Enter effort from 1 to 10 or reps in reserve from 0 to 10.'
}

export function targetAchievement(set: SetResult, target: SetTarget): 'met' | 'below' | 'unscored' {
  if (set.status !== 'completed' || setError(set,target) || target.min === undefined || set.unit !== target.unit) return 'unscored'
  return set.amount! >= target.min && (!target.perSide || set.right! >= target.min) ? 'met' : 'below'
}
export function completedSets(movement: MovementResult) {
  return movement.sets.filter(set => set.status === 'completed' && !setError(set,movement.target))
}

export function canFinish(execution: WorkoutExecution) {
  return execution.movements.length > 0 && execution.movements.every(movement =>
    movement.resolved && movement.sets.every(set => set.status !== 'pending' && (set.status !== 'completed' || !setError(set,movement.target)))) &&
    execution.movements.some(movement => completedSets(movement).length > 0)
}

export function isWorkoutExecution(value: unknown): value is WorkoutExecution {
  const data = value as WorkoutExecution | null
  return data?.version === 1 && typeof data.plan?.id === 'string' && typeof data.plan.title === 'string' &&
    Array.isArray(data.plan.exercises) && Array.isArray(data.movements) && data.movements.length === data.plan.exercises.length &&
    data.movements.every((movement,index) => movement?.original?.id === data.plan.exercises[index]?.id &&
      typeof movement?.exercise?.id === 'string' && typeof movement.exercise.name === 'string' &&
      !!movement.target && ['reps','seconds','steps','metres'].includes(movement.target.unit) &&
      typeof movement.target.perSide === 'boolean' && positiveInteger(movement.target.count,30) && typeof movement.resolved === 'boolean' &&
      Array.isArray(movement.sets) && movement.sets.length <= 60 && new Set(movement.sets.map(set => set?.slot)).size === movement.sets.length &&
      movement.sets.every(set => set && positiveInteger(set.slot,1000) &&
        ['pending','completed','skipped','removed'].includes(set.status) &&
        ['bodyweight','weight','band','assisted'].includes(set.resistance) &&
        (set.weightUnit === 'lb' || set.weightUnit === 'kg') &&
        (set.status !== 'completed' || !setError(set,movement.target))))
}

export function readinessEvidence(log: WorkoutLog, exerciseId?: string): boolean {
  if (!isWorkoutExecution(log.execution) || log.discomfort || log.execution.sensation !== 'none') return false
  const movements = exerciseId ? log.execution.movements.filter(movement =>
    movement.exercise.id === exerciseId && movement.original.id === exerciseId) : log.execution.movements
  return movements.length > 0 && movements.every(movement => {
    const expected = movement.sets.filter(set => set.prescribed)
    return movement.resolved && expected.length === movement.target.count &&
      movement.sets.every(set => set.status === 'completed' && !setError(set,movement.target) &&
        set.controlled === true && set.sensation === 'none' && set.resistance === movement.target.resistance &&
        (set.rir !== undefined || set.effort !== undefined) &&
        (set.rir === undefined || set.rir >= 2) && (set.effort === undefined || set.effort <= 7)) &&
      expected.every(set => targetAchievement(set,movement.target) === 'met')
  })
}

export function reportedSymptoms(execution: WorkoutExecution) {
  return execution.sensation === 'pain' || execution.sensation === 'discomfort' ||
    execution.movements.some(movement => movement.sets.some(set => set.sensation === 'pain' || set.sensation === 'discomfort'))
}

export function previousComparable(history: WorkoutLog[], target: MovementResult) {
  for (const log of [...history].sort((a,b) => b.completedAt.localeCompare(a.completedAt))) {
    const movement = log.execution?.movements.find(item => item.exercise.id === target.exercise.id &&
      item.target.unit === target.target.unit && item.target.perSide === target.target.perSide && completedSets(item).length)
    if (movement) return { date:log.completedAt,sets:completedSets(movement) }
  }
}

export function describeSet(set: SetResult, target: SetTarget) {
  const parts = [`${set.amount ?? '—'}${target.perSide ? ` left / ${set.right ?? '—'} right` : ''} ${set.unit}`]
  if (set.resistance === 'weight') parts.push(`${set.weight} ${set.weightUnit} per implement${set.implements === 2 ? ` (${Number(((set.weight ?? 0) * 2).toFixed(3))} ${set.weightUnit} combined)` : ''}`)
  if (set.resistance === 'band' && set.band) parts.push(set.band)
  if (set.resistance === 'assisted') parts.push('Assisted')
  return parts.join(' · ')
}
