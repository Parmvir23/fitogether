import { catalogById } from './catalog'
import type { Exercise, MemberId, WorkoutLog, WorkoutPlan } from './domain'
import { planMinutes, prescribe, weeklySetTotals } from './sessionPlanning'
import { permitted, weekStart, type TrainingPreferences } from './training'
import { copyProgramDraft, dateWeekNumber, localDateKey, programWeekPlans, stableUuid, validateTrainingProgram, type TrainingProgram } from './trainingProgram'
import { completedSets, getSetTarget, isWorkoutExecution, type MovementResult, type ResultUnit, type SetResult } from './workoutPerformance'

export interface ProgressionPreferences {
  pace: 'standard' | 'conservative'
  weightUnit: 'lb' | 'kg'
  weights: number[]
  bands: string[]
}
export const defaultProgression: ProgressionPreferences = {pace:'standard',weightUnit:'lb',weights:[],bands:[]}
export function parseProgression(value: unknown): ProgressionPreferences {
  const item = value as Partial<ProgressionPreferences> | null
  return {
    pace:item?.pace === 'conservative' ? 'conservative' : 'standard',
    weightUnit:item?.weightUnit === 'kg' ? 'kg' : 'lb',
    weights:Array.isArray(item?.weights) ? [...new Set(item.weights.filter(weight => typeof weight === 'number' && Number.isFinite(weight) && weight > 0 && weight <= 1000))].sort((a,b) => a-b).slice(0,40) : [],
    bands:Array.isArray(item?.bands) ? [...new Set(item.bands.filter(band => typeof band === 'string').map(band => band.trim().slice(0,40)).filter(Boolean))].slice(0,20) : [],
  }
}

export type Adjustment =
  | {field:'amount'; value:number; unit:ResultUnit; load?:{value:number;unit:'lb'|'kg'}; band?:string}
  | {field:'sets'; value:number}
  | {field:'weight'; value:number; unit:'kg'|'lb'}
  | {field:'band'; value:string}
  | {field:'variation'; value:string}
  | {field:'control'; value:string}
  | {field:'support'; value:'rail'}
export type ProgressionAction = 'progress' | 'maintain' | 'regress' | 'substitute' | 'review'
export interface ProgressionDecision {
  exercise: Exercise
  action: ProgressionAction
  reason: string
  evidenceIds: string[]
  improvement?: string
  options: Adjustment[]
}
export interface TrainingReview {
  effectiveOn: string
  decisions: ProgressionDecision[]
  missed: number
  fatigued: number
  scheduled: WorkoutPlan[]
}

interface Observation { log:WorkoutLog; result:MovementResult; sets:SetResult[] }
export function comparableTarget(a: MovementResult['target'], b: MovementResult['target']) {
  return a.count === b.count && a.perSide === b.perSide && a.unit === b.unit && a.min === b.min && a.max === b.max &&
    a.resistance === b.resistance && a.load?.value === b.load?.value && a.load?.unit === b.load?.unit && a.band === b.band
}
function allSetsCompleted(observation: Observation) {
  const {result,sets} = observation
  return result.resolved && result.sets.filter(set => set.prescribed).length === result.target.count &&
    result.sets.every(set => set.status === 'completed') && sets.length === result.target.count
}
function amount(set: SetResult, perSide: boolean) {
  return perSide ? Math.min(set.amount ?? 0,set.right ?? 0) : set.amount ?? 0
}
function sameLoad(set: SetResult, first: SetResult) {
  return set.resistance === first.resistance && set.unit === first.unit &&
    (set.resistance !== 'weight' || (set.weight === first.weight && set.weightUnit === first.weightUnit && set.implements === first.implements)) &&
    (set.resistance !== 'band' || set.band?.toLowerCase() === first.band?.toLowerCase())
}
function symptoms(item: Observation) {
  const execution = item.log.execution!
  const local = item.result.sets.some(set => set.sensation === 'pain' || set.sensation === 'discomfort')
  const otherLogged = execution.movements.some(movement => movement.sets.some(set => set.sensation === 'pain' || set.sensation === 'discomfort'))
  return local || execution.sensation === 'pain' || execution.sensation === 'discomfort' || (!!item.log.discomfort && !otherLogged)
}
function highEffort(item: Observation) {
  return (item.log.rpe ?? 0) >= 9 || item.sets.some(set => (set.effort ?? 0) >= 9 || set.rir === 0)
}
function isReady(item: Observation, minRir: number, maxEffort: number) {
  return allSetsCompleted(item) && !symptoms(item) && item.log.execution?.sensation === 'none' && item.sets.every(set =>
    set.controlled === true && set.sensation === 'none' && (set.rir !== undefined || set.effort !== undefined) &&
    (set.rir === undefined || set.rir >= minRir) && (set.effort === undefined || set.effort <= maxEffort))
}
function nextMonday(now: Date) {
  const date = weekStart(now)
  date.setDate(date.getDate() + 7)
  return date
}
export function programForDate(program: TrainingProgram, history: TrainingProgram[], date: Date) {
  let current = program
  const visited = new Set<string>()
  while (current.revision && localDateKey(date) < current.revision.effectiveOn && !visited.has(current.id)) {
    visited.add(current.id)
    const parent = history.find(item => item.id === current.revision?.parentId)
    if (!parent) return undefined
    current = parent
  }
  return current
}
export function uniqueWorkoutHistory(logs: WorkoutLog[], member: MemberId, now: Date) {
  const seen = new Set<string>()
  return logs.filter(log => log.memberId === member && Number.isFinite(Date.parse(log.completedAt)) && Date.parse(log.completedAt) <= +now)
    .sort((a,b) => Date.parse(a.completedAt) - Date.parse(b.completedAt) || a.id.localeCompare(b.id))
    .filter(log => {
      if (seen.has(log.workoutId)) return false
      seen.add(log.workoutId); return true
    }).reverse()
}

function evaluate(exercise: Exercise, history: WorkoutLog[], program: TrainingProgram, prefs: TrainingPreferences, settings: ProgressionPreferences, overdue: boolean, sessionKind:WorkoutPlan['kind']): ProgressionDecision {
  const target = getSetTarget(exercise)
  const relevant: Observation[] = history.flatMap(log => {
    if (!isWorkoutExecution(log.execution)) return []
    const result = log.execution.movements.find(item => item.original.id === exercise.id && comparableTarget(item.target,target))
      ?? log.execution.movements.find(item => item.original.id === exercise.id || item.exercise.id === exercise.id)
    return result ? [{log,result,sets:completedSets(result).filter(set => set.prescribed)}] : []
  })
  const sameVersion = relevant.filter(item => item.log.programId === program.id && item.log.programVersion === program.version)
  const latest = relevant[0]
  const decision = (action: ProgressionAction, reason: string, options: Adjustment[] = [], evidence = sameVersion.slice(0,3), improvement?:string): ProgressionDecision =>
    ({exercise,action,reason,options,evidenceIds:evidence.map(item => item.log.id),improvement})
  if (prefs.painReported) return decision('review','Your profile reports pain or a significant limitation. Resolve that before changing the plan.')
  if (latest && symptoms(latest)) return decision('review','Pain or discomfort was reported. Pause this movement if it hurts. Seek qualified guidance for persistent or concerning symptoms.',[],[latest])
  if (sameVersion[0] && sameVersion[0].result.exercise.id !== exercise.id) {
    const replacement = catalogById.get(sameVersion[0].result.exercise.id)?.local
    const related = [...exercise.details?.regressions ?? [],...exercise.details?.progressions ?? []]
    if (replacement && related.includes(replacement.id) && permitted(replacement,prefs,history)) {
      return decision('substitute','You used this reviewed variation instead. Keep it only if it suits you.',[{field:'variation',value:replacement.id}])
    }
    return decision('review','You substituted this movement. Review the exercise before changing its prescription.')
  }
  const seenDays = new Set<string>()
  const entries = sameVersion.filter(item => {
    const day = localDateKey(new Date(item.log.completedAt))
    if (seenDays.has(day)) return false
    seenDays.add(day); return true
  })
  if (!entries.length) return decision('maintain','No logged performance for this version yet.')
  const first = entries[0]!
  const previous = entries[1]
  const counts = (item: Observation) => item.sets.map(set => amount(set,target.perSide))
  const load = first.sets[0]
  const comparable = (item: Observation) => item.result.exercise.id === exercise.id && comparableTarget(item.result.target,target) &&
    !!load && item.sets.length > 0 && item.sets.every(set => sameLoad(set,load))
  const improvement = previous && comparable(previous) && comparable(first) && allSetsCompleted(first) && allSetsCompleted(previous)
    && Math.min(...counts(first)) > Math.min(...counts(previous))
    ? `Every prescribed set reached at least ${Math.min(...counts(first))} ${load!.unit}, up from ${Math.min(...counts(previous))}.` : undefined
  const declining = entries.length >= 3 && entries.slice(0,3).every(item => comparable(item) && allSetsCompleted(item)) &&
    Math.min(...counts(entries[2]!)) > Math.min(...counts(entries[1]!)) && Math.min(...counts(entries[1]!)) > Math.min(...counts(first))
  if ((previous && highEffort(first) && highEffort(previous)) || declining) {
    if (sessionKind === 'balance' && exercise.id === 'step-down' && target.resistance !== 'assisted') {
      return decision('regress','The balance drill has been demanding. Keep the same dose with hand support at a stable rail.',[{field:'support',value:'rail'}])
    }
    return target.count > 1
      ? decision('regress',declining ? 'Performance declined across three comparable sessions. Consider one fewer set.' : 'Effort was high twice. Consider one fewer set next week.',[{field:'sets',value:target.count-1}],entries.slice(0,3))
      : decision('review','Repeated high effort or declining performance at one prescribed set needs review.')
  }
  if (overdue) return decision('maintain','A scheduled workout was missed or only partly logged. Continue at the current dose when ready.',[],entries,improvement)
  if (highEffort(first)) return decision('maintain','The last session was unusually hard. Repeat the current prescription.',[],entries,improvement)
  const required = prefs.level === 'starting' || settings.pace === 'conservative' || prefs.primaryGoal === 'healthy-aging' ? 3 : 2
  const evidence = entries.slice(0,required)
  const minRir = prefs.level === 'starting' || prefs.primaryGoal === 'healthy-aging' ? 3 : 2
  if (evidence.length < required) return decision('maintain',`Collect ${required} comparable sessions on separate days.`,[],evidence,improvement)
  if (evidence.some(item => !comparable(item) || !isReady(item,minRir,8-minRir))) {
    return decision('maintain','Recent sets differ in load or prescription, are incomplete, or lack explicit effort, control and symptom feedback.',[],evidence,improvement)
  }
  const current = load!
  if (current.resistance !== target.resistance || (target.load && (target.load.value !== current.weight || target.load.unit !== current.weightUnit)) ||
    (target.band && target.band.toLowerCase() !== current.band?.toLowerCase())) {
    return decision('maintain','Repeat the prescribed resistance or support before increasing it.',[],evidence,improvement)
  }
  const low = Math.min(...evidence.flatMap(counts))

  const offer = (reason:string, ...options:Adjustment[]) => decision('progress',reason,options,evidence,improvement)
  const raise = (unit:ResultUnit, value:number): Adjustment => ({field:'amount',unit,value,
    ...(current.resistance === 'weight' && current.weight !== undefined ? {load:{value:current.weight,unit:current.weightUnit}} : {}),
    ...(current.resistance === 'band' && current.band ? {band:current.band} : {})})
  if (target.carry && current.unit !== target.unit) {
    if (current.unit === 'metres' && low > 0 && low <= 30) {
      return offer('The same carry was logged consistently in metres. Use the recorded distance at the same resistance.',raise('metres',low))
    }
    return decision('maintain','Use the same carry unit and resistance to compare performance.',[],evidence,improvement)
  }
  if (target.min === undefined || low < target.min) return decision('maintain','Build consistency at the minimum target first.',[],evidence,improvement)
  const ceiling = target.max ?? target.min
  const reviewedHarder = () => (exercise.details?.progressions ?? []).flatMap(id => {
    const candidate = catalogById.get(id)?.local
    if (!candidate || !permitted(candidate,prefs,history)) return []
    const next = getSetTarget(candidate)
    // A variation proposal must keep resistance family and measurement type.
    return next.resistance === target.resistance && next.unit === target.unit && next.perSide === target.perSide ? [{field:'variation' as const,value:id}] : []
  })

  if (exercise.kind === 'mobility') {
    if (exercise.progressionTarget?.technique) return decision('maintain','Repeat the comfortable range and control cue.',[],evidence,improvement)
    return offer('Control and comfort were consistent. Practise a smooth, self-selected range at the same dose.',{field:'control',value:'Move slowly through a comfortable range you can control. Keep the same dose and avoid forcing range.'})
  }
  if (exercise.kind === 'balance' || sessionKind === 'balance') {
    const variations = reviewedHarder()
    return variations.length && low >= ceiling
      ? offer('Balance was controlled at the target. Try a reviewed variation while retaining support when needed.',...variations)
      : decision('maintain','Keep the current support and difficulty. There is no eligible reviewed harder balance option.',[],evidence,improvement)
  }
  if (current.unit === target.unit && current.unit === 'reps' && (low < ceiling || (!target.max || target.min === target.max) && ceiling < 12 && current.resistance === 'bodyweight')) {
    return offer('You met the current target with room to spare. Add one repetition while keeping resistance the same.',raise('reps',Math.min(low + 1,low < ceiling ? ceiling : 12)))
  }
  if (current.resistance === 'weight' && current.unit === target.unit && low >= ceiling && settings.weightUnit === current.weightUnit && current.weight) {
    const weight = current.weight
    const cap = settings.pace === 'conservative' || prefs.level === 'starting' ? 0.05 : 0.10
    const next = settings.weights.find(value => value > weight)
    if (next !== undefined && next <= weight * (1 + cap) + 0.0001) {
      return offer('Every set reached the top of the range. The next available weight fits your increment limit.',{field:'weight',value:next,unit:settings.weightUnit})
    }
  }
  if (current.resistance === 'band' && low >= ceiling) {
    const index = settings.bands.findIndex(band => band.toLowerCase() === current.band?.toLowerCase())
    const next = index >= 0 ? settings.bands[index+1] : undefined
    if (next) return offer('Every set reached the top of the range. Use the next band in your saved resistance order.',{field:'band',value:next})
  }
  if (exercise.id === 'suitcase-carry' && low >= ceiling && current.unit === target.unit && ['seconds','steps','metres'].includes(current.unit)) {
    const cap = current.unit === 'seconds' ? 40 : 30
    if (ceiling < cap) return offer('Carries were controlled at the same resistance. Add a small amount to each side.',raise(current.unit,Math.min(cap,ceiling+(current.unit === 'seconds' ? 5 : 2))))
  }
  if (current.unit === target.unit && current.unit === 'seconds' && current.resistance === 'bodyweight' && low >= ceiling) {
    const limit = exercise.kind === 'cardio' ? 40 : 45
    if (ceiling < limit) return offer(
      exercise.kind === 'cardio' ? 'Intervals were comfortable. Extend work time and keep the same rounds and easy recovery.' : 'Timed sets were controlled. Extend each hold slightly at the same difficulty.',
      raise('seconds',Math.min(limit,ceiling+5)),
    )
  }
  if (current.resistance === 'bodyweight' && low >= ceiling) {
    const variations = reviewedHarder()
    if (variations.length) return offer('The current dose was consistent. A reviewed harder variation is available.',...variations)
  }
  return decision('maintain',current.resistance === 'weight' || current.resistance === 'band'
    ? 'The next safe resistance step is unavailable or has not been configured.' : 'The current goal is met; no verified harder option fits this prescription.',[],evidence,improvement)
}

export function buildTrainingReview(program: TrainingProgram, allPrograms: TrainingProgram[], logs: WorkoutLog[], member: MemberId, prefs: TrainingPreferences, settings: ProgressionPreferences, now: Date): TrainingReview {
  const upcoming = nextMonday(now)
  const effectiveOn = localDateKey(upcoming)
  const scheduled = programWeekPlans(program,upcoming).filter(plan => plan.exercises.length)
  const recent = uniqueWorkoutHistory(logs,member,now).filter(log => Date.parse(log.completedAt) >= +now - 35 * 86400000)
  let missed = 0
  for (let daysAgo=1; daysAgo<=7; daysAgo++) {
    const date = new Date(now); date.setDate(date.getDate()-daysAgo)
    const plan = programWeekPlans(programForDate(program,allPrograms,date),date)[date.getDay()]!
    if (!plan.exercises.length || localDateKey(date) < program.startDate) continue
    if (!recent.some(log => log.workoutId === plan.id && isWorkoutExecution(log.execution) &&
      log.execution.movements.every(movement => allSetsCompleted({log,result:movement,sets:completedSets(movement).filter(set => set.prescribed)})))) missed++
  }
  const byId = new Map(scheduled.flatMap(plan => plan.exercises.map(exercise => [exercise.id,{exercise,kind:plan.kind}] as const)))
  return {effectiveOn,scheduled,missed,fatigued:recent.slice(0,3).filter(log => (log.rpe ?? 0) >= 9).length,
    decisions:[...byId.values()].map(({exercise,kind}) => evaluate(exercise,recent,program,prefs,settings,missed > 0,kind))}
}

export function adjustmentLabel(change: Adjustment) {
  switch (change.field) {
    case 'amount': return `${change.value} ${change.unit} per set`
    case 'sets': return `${change.value} working ${change.value === 1 ? 'set' : 'sets'}`
    case 'weight': return `${change.value} ${change.unit} per implement`
    case 'band': return `Band: ${change.value}`
    case 'variation': return catalogById.get(change.value)?.name ?? change.value
    case 'support': return 'Use hand support at a stable rail'
    case 'control': return 'Practise comfortable range and control'
  }
}

export function applyAdjustment(exercise: Exercise, change: Adjustment, prefs: TrainingPreferences): Exercise {
  const target = getSetTarget(exercise)
  const previous = exercise.progressionTarget
  const interval = /rounds?\s*·/.test(exercise.prescription)
  if (change.field === 'variation') {
    const movement = catalogById.get(change.value)?.local
    if (!movement) throw new Error('The exercise is unavailable.')
    const next = prescribe(movement,prefs,target.count)
    return { ...next, prescription:exercise.prescription, duration:exercise.duration, plannedSeconds:exercise.plannedSeconds,
      trackingUnit:exercise.trackingUnit,
      progressionTarget:{...previous,load:undefined,band:undefined,resistance:getSetTarget(next).resistance} }
  }
  if (change.field === 'weight' || change.field === 'band') {
    const range = target.unit === 'reps' ? previous?.originalRange : undefined
    const prescription = range ? `${target.count} × ${range[0]}–${range[1]} reps${target.perSide ? ' each side' : ''}` : exercise.prescription
    const resistance = change.field === 'weight' ? {load:{value:change.value,unit:change.unit}} : {band:change.value}
    return {...exercise,prescription,progressionTarget:{...previous,...resistance,amount:range ? undefined : previous?.amount}}
  }
  if (change.field === 'support') return {...exercise,progressionTarget:{...previous,resistance:'assisted',technique:'Use hand support at a stable rail throughout the set.'}}
  if (change.field === 'control') return {...exercise,progressionTarget:{...previous,technique:change.value}}
  if (change.field === 'sets') {
    const prescription = exercise.prescription.replace(/^\d+/, String(change.value))
    const work = Math.max(0,(exercise.plannedSeconds ?? 30) - 30 - (target.count-1)*(target.restSeconds ?? 0)) / target.count
    const plannedSeconds = 30 + change.value*work + (change.value-1)*(target.restSeconds ?? 0)
    return {...exercise,workSets:interval ? 0 : change.value,prescription,plannedSeconds}
  }
  const units = change.unit === 'seconds' ? 'sec' : change.unit
  const originalRange = previous?.originalRange ?? (target.unit === 'reps' && target.min !== undefined && target.max !== undefined && target.max > target.min
    ? [target.min,target.max] as [number,number] : undefined)
  const upper = change.unit === 'reps' && originalRange && originalRange[1] > change.value ? `–${originalRange[1]}` : ''
  const prescription = interval ? exercise.prescription.replace(/(·\s*)\d+\s*sec/,`$1${change.value} sec`)
    : `${target.count} × ${change.value}${upper} ${units}${target.perSide ? ' each side' : ''}`
  const added = Math.max(0,change.value-(change.unit === target.unit ? target.max ?? change.value : change.value)) * target.count * (target.perSide ? 2 : 1) * (change.unit === 'reps' ? 3 : 1)
  return {...exercise,prescription,plannedSeconds:(exercise.plannedSeconds ?? 30)+added,
    progressionTarget:{...previous,amount:upper ? undefined : change.value,unit:change.unit,originalRange,load:change.load ?? previous?.load,band:change.band ?? previous?.band}}
}

export function buildRevision(program: TrainingProgram, review: TrainingReview, selected: Record<string,Adjustment>, prefs: TrainingPreferences, logs: WorkoutLog[], now: Date, undo?: TrainingProgram) {
  if (!undo && program.revision && localDateKey(now) < program.revision.effectiveOn) throw new Error('A change is already scheduled. Undo it or wait for it to take effect.')
  if (undo && (!program.revision || program.revision.parentId !== undo.id || localDateKey(now) >= program.revision.effectiveOn)) throw new Error('This revision can no longer be undone.')
  const changes = Object.entries(selected).sort(([a],[b]) => a.localeCompare(b))
  if (!undo && !changes.length) throw new Error('Choose a proposed change first.')
  for (const [exerciseId,change] of changes) {
    if (!review.decisions.find(item => item.exercise.id === exerciseId)?.options.some(option => JSON.stringify(option) === JSON.stringify(change))) throw new Error('That adjustment is no longer available.')
  }
  const effectiveOn = undo ? program.revision!.effectiveOn : review.effectiveOn
  const evidenceIds = [...new Set(review.decisions.filter(item => selected[item.exercise.id]).flatMap(item => item.evidenceIds))].sort()
  const id = stableUuid(JSON.stringify({parent:program.id,effectiveOn,changes,undo:undo?.id,evidenceIds}))
  const revised = copyProgramDraft(undo ?? program,id,program.version+1)
  const firstWeek = Math.min(revised.weeks.length-1,dateWeekNumber(new Date(`${effectiveOn}T12:00:00`),revised.startDate))
  revised.revision = {parentId:program.id,effectiveOn,kind:undo ? 'undo' : 'review',evidenceIds,
    explanations:changes.flatMap(([exerciseId,change]) => {
      const decision = review.decisions.find(item => item.exercise.id === exerciseId)
      return decision ? [{exerciseId,name:decision.exercise.name,change:adjustmentLabel(change),
        reason:change.field === 'sets' && decision.action !== 'regress' ? 'You chose a manual set reduction.' : decision.reason}] : []
    }),
  }
  if (!undo) revised.weeks = revised.weeks.map((week,index) => index < firstWeek ? week : ({
    ...week,sessions:week.sessions.map(session => {
      const exercises = session.exercises.map(exercise => {
        const reference = review.decisions.find(item => item.exercise.id === exercise.id)?.exercise
        return reference && selected[exercise.id] && comparableTarget(getSetTarget(exercise),getSetTarget(reference))
          ? applyAdjustment(exercise,selected[exercise.id]!,prefs) : exercise
      })
      if (new Set(exercises.map(exercise => exercise.id)).size !== exercises.length) throw new Error('That variation is already in the session.')
      const duration = planMinutes(exercises)
      const optionalExercises = (session.optionalExercises ?? []).filter(item => !exercises.some(exercise => exercise.id === item.id))
        .reduce<Exercise[]>((all,exercise) => planMinutes([...exercises,...all,exercise]) <= prefs.minutes ? [...all,exercise] : all,[])
      return {...session,exercises,duration,estimatedMinutes:duration,optionalExercises}
    }),
  }))
  revised.weeklyVolume = weeklySetTotals(revised.weeks[firstWeek]?.sessions ?? [])
  const error = validateTrainingProgram(revised,prefs,logs)[0]
  if (error) throw new Error(error)
  return revised
}
