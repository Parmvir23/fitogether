import { questKind } from './game'
import { readinessEvidence } from './workoutPerformance'
import { catalogById, workoutMovements as exerciseLibrary } from './catalog'
export { workoutMovements as exerciseLibrary, localGuides as guideLibrary } from './catalog'
import type { MovementPattern } from './exerciseDetails'
import { normalizeAvatarId, type AvatarId } from './avatars'
import type { Exercise, MemberId, WorkoutLog } from './domain'

export const equipmentOptions = [
  { id: 'band', label: 'Resistance band' },
  { id: 'dumbbells', label: 'Dumbbells (including Bowflex)' },
  { id: 'kettlebell', label: 'Kettlebell' },
  { id: 'step', label: 'Stable exercise step' },
  { id: 'bench', label: 'Stable workout bench' },
  { id: 'anchor', label: 'Secure band anchor' },
] as const
export type Equipment = typeof equipmentOptions[number]['id']
export type TrainingLevel = 'starting' | 'regular' | 'experienced'
export type TrainingGoal = 'strength' | 'muscle' | 'general' | 'mobility' | 'balance' | 'cardio' | 'healthy-aging'
export type TrainingLocation = 'home' | 'gym' | 'outdoors' | 'mixed'
export type LimitedArea = 'knees' | 'hips' | 'back' | 'shoulders' | 'ankles' | 'wrists'
export interface EquipmentItem { id: string; name: string; type: Equipment | 'other' }
export interface ExerciseRule {
  favorite?: boolean
  excluded?: boolean
  reason?: string
  replacementId?: string
  ready?: boolean
}
export const splitOptions = {
  auto: 'Recommended', full: 'Full body', upperLower: 'Upper / lower',
  ppl: 'Push / pull / legs', hybrid: 'Hybrid', custom: 'Custom schedule',
} as const
export type TrainingSplit = keyof typeof splitOptions
export const sessionTypes = ['full', 'upper', 'lower', 'push', 'pull', 'legs', 'mobility', 'balance', 'conditioning'] as const
export type SessionType = typeof sessionTypes[number]
export interface TrainingPreferences {
  avatarId: AvatarId | null
  workoutView: 'cards' | 'list'
  equipment: Equipment[]
  level: TrainingLevel
  minutes: number
  equipmentItems: EquipmentItem[]
  impact: boolean
  hiit: boolean
  power: boolean
  exerciseRules: Record<string, ExerciseRule>
  split?: TrainingSplit
  customDays?: Partial<Record<number, SessionType>>
  primaryGoal: TrainingGoal
  secondaryGoals: TrainingGoal[]
  weeklyFrequency: number
  trainingDays: number[]
  location: TrainingLocation
  preferredPatterns: MovementPattern[]
  limitedPatterns: MovementPattern[]
  limitedAreas: LimitedArea[]
  painReported: boolean
  excludedExerciseIds: string[]
  progression?: import('./adaptiveProgression').ProgressionPreferences
  declinedReviews?: string[]
}
export const defaultPreferences: TrainingPreferences = {
  avatarId: null, workoutView: 'cards', equipment: [], equipmentItems: [], level: 'regular', minutes: 30,
  impact: false, hiit: false, power: false, exerciseRules: {}, primaryGoal: 'general', secondaryGoals: [],
  weeklyFrequency: 3, trainingDays: [1, 3, 5], location: 'home', preferredPatterns: [], limitedPatterns: [],
  limitedAreas: [], painReported: false, excludedExerciseIds: [],
}
const trainingGoals: TrainingGoal[] = ['strength','muscle','general','mobility','balance','cardio','healthy-aging']
const locations: TrainingLocation[] = ['home','gym','outdoors','mixed']
const limitedAreas: LimitedArea[] = ['knees','hips','back','shoulders','ankles','wrists']
export function readPreferences(value: unknown): TrainingPreferences {
  if (!value || typeof value !== 'object') return { ...defaultPreferences }
  const p = value as Partial<TrainingPreferences>
  const legacyGoal = (value as { goal?: unknown }).goal
  const oldGoal: TrainingGoal = legacyGoal === 'strength' ? 'strength' : legacyGoal === 'mobility' ? 'mobility' : legacyGoal === 'conditioning' ? 'cardio' : 'general'
  const validPattern = (item: unknown): item is MovementPattern => typeof item === 'string' && movementPatterns.includes(item as MovementPattern)
  return {
    avatarId: normalizeAvatarId(p.avatarId),
    workoutView: p.workoutView === 'list' ? 'list' : 'cards',
    equipment: Array.isArray(p.equipment) ? equipmentOptions.filter(e => p.equipment?.includes(e.id)).map(e => e.id) : [],
    equipmentItems: Array.isArray(p.equipmentItems) ? p.equipmentItems.filter((item): item is EquipmentItem =>
      !!item && typeof item.id === 'string' && typeof item.name === 'string' &&
      (item.type === 'other' || equipmentOptions.some(e => e.id === item.type))
    ).map(item => ({ ...item, name: item.name.trim().slice(0, 80) })) : [],
    level: p.level === 'starting' || p.level === 'experienced' ? p.level : 'regular',
    minutes: typeof p.minutes === 'number' && p.minutes >= 10 && p.minutes <= 60 ? Math.round(p.minutes / 5) * 5 : 30,
    impact: p.impact === true,
    hiit: p.hiit === true,
    power: p.power === true,
    split: p.split && Object.prototype.hasOwnProperty.call(splitOptions, p.split) ? p.split : 'auto',
    customDays: Object.fromEntries(Object.entries(p.customDays ?? {}).filter(([day, type]) =>
      /^[0-6]$/.test(day) && type !== undefined && sessionTypes.includes(type))),
    primaryGoal: trainingGoals.includes(p.primaryGoal as TrainingGoal) ? p.primaryGoal as TrainingGoal : oldGoal,
    secondaryGoals: Array.isArray(p.secondaryGoals) ? [...new Set(p.secondaryGoals.filter((item): item is TrainingGoal => trainingGoals.includes(item as TrainingGoal)))].filter(item => item !== (trainingGoals.includes(p.primaryGoal as TrainingGoal) ? p.primaryGoal : oldGoal)) : [],
    weeklyFrequency: Number.isInteger(p.weeklyFrequency) && p.weeklyFrequency! >= 1 && p.weeklyFrequency! <= 5 ? p.weeklyFrequency! : 3,
    trainingDays: Array.isArray(p.trainingDays) ? [...new Set(p.trainingDays.filter((day): day is number => Number.isInteger(day) && day >= 0 && day <= 6))].slice(0, 5) : [1, 3, 5],
    location: locations.includes(p.location as TrainingLocation) ? p.location as TrainingLocation : 'home',
    preferredPatterns: Array.isArray(p.preferredPatterns) ? [...new Set(p.preferredPatterns.filter(validPattern))] : [],
    exerciseRules: p.exerciseRules && typeof p.exerciseRules === 'object' && !Array.isArray(p.exerciseRules)
      ? Object.fromEntries(Object.entries(p.exerciseRules).filter(([id, rule]) => /^[a-z0-9-]{1,80}$/.test(id) && rule && typeof rule === 'object').map(([id, rule]) => [id, {
        favorite: rule.favorite === true, excluded: rule.excluded === true, ready: rule.ready === true,
        reason: typeof rule.reason === 'string' ? rule.reason.slice(0, 80) : undefined,
        replacementId: typeof rule.replacementId === 'string' ? rule.replacementId.slice(0, 80) : undefined,
      }])) : {},
    limitedPatterns: Array.isArray(p.limitedPatterns) ? [...new Set(p.limitedPatterns.filter(validPattern))] : [],
    limitedAreas: Array.isArray(p.limitedAreas) ? [...new Set(p.limitedAreas.filter((area): area is LimitedArea => limitedAreas.includes(area as LimitedArea)))] : [],
    painReported: p.painReported === true,
    progression:p.progression,
    declinedReviews:Array.isArray(p.declinedReviews) ? p.declinedReviews.filter(value => typeof value === 'string' && value.length <= 120).slice(-100) : [],
    excludedExerciseIds: Array.isArray(p.excludedExerciseIds) ? [...new Set(p.excludedExerciseIds.filter((id): id is string => typeof id === 'string' && catalogById.get(id)?.eligible === true))] : [],
  }
}
export const movementPatterns: MovementPattern[] = ['elbow-flexion','horizontal-push','vertical-push','horizontal-pull','vertical-pull','squat','hinge','lunge','anti-extension','anti-rotation','anti-lateral','spinal-stability','trunk-flexion','hip-mobility','spine-mobility','ankle','shoulder','wrist','balance','coordination','functional','flexibility','conditioning','power']
export function availableEquipment(prefs: TrainingPreferences): Equipment[] {
  return [...new Set([...prefs.equipment, ...prefs.equipmentItems.flatMap(item => item.type === 'other' ? [] : [item.type])])]
}
export function usableEquipment(prefs: TrainingPreferences): Equipment[] {
  const available = availableEquipment(prefs)
  return prefs.location === 'outdoors' ? available.filter(item => item !== 'bench' && item !== 'anchor') : available
}
export function validateTrainingProfile(prefs: TrainingPreferences): string[] {
  const errors: string[] = []
  if (!trainingGoals.includes(prefs.primaryGoal)) errors.push('Choose a primary training goal.')
  if (!Number.isInteger(prefs.weeklyFrequency) || prefs.weeklyFrequency < 1 || prefs.weeklyFrequency > 5) errors.push('Choose 1 to 5 training days per week.')
  if (new Set(prefs.trainingDays).size !== prefs.trainingDays.length || prefs.trainingDays.some(day => !Number.isInteger(day) || day < 0 || day > 6)) errors.push('Choose valid preferred weekdays.')
  else if (prefs.trainingDays.length !== prefs.weeklyFrequency) errors.push(`Choose exactly ${prefs.weeklyFrequency} preferred days.`)
  if (!Number.isInteger(prefs.minutes) || prefs.minutes < 10 || prefs.minutes > 60 || prefs.minutes % 5 !== 0) errors.push('Choose a session length from 10 to 60 minutes in 5-minute steps.')
  return errors
}
type Dose = 'reps' | 'side' | 'hold' | 'hold-side' | 'interval' | 'stretch'
type Pattern = 'squat' | 'hinge' | 'single-leg' | 'push' | 'pull' | 'shoulder' | 'core' | 'ankle' | 'wrist' | 'spine' | 'hip' | 'conditioning'
export interface Movement extends Exercise {
  pattern: Pattern
  dose: Dose
  requires: Equipment[]
}
function dateKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
}
export function weekStart(date: Date) {
  const d = new Date(date); d.setHours(0,0,0,0); d.setDate(d.getDate() - (d.getDay()+6)%7); return d
}
export function trainingStage(logs: WorkoutLog[], member: MemberId, date = new Date()) {
  const current = weekStart(date).getTime()
  const weeks = new Map<number, WorkoutLog[]>()
  for (const log of logs) {
    if (log.memberId !== member || !log.workoutId.startsWith('training-')) continue
    const time = new Date(log.completedAt)
    if (!Number.isFinite(time.getTime())) continue
    const start = weekStart(time).getTime()
    if (start >= current) continue
    weeks.set(start, [...(weeks.get(start) ?? []), log])
  }
  let stage = 0
  for (const [, entries] of [...weeks].sort((a,b) => a[0]-b[0])) {
    if (entries.some(e => e.discomfort)) { stage = Math.max(0, stage-1); continue }
    const strength = entries.filter(e => questKind(e.workoutId,e.workoutKind) === 'strength')
    const days = new Set(strength.map(e => dateKey(new Date(e.completedAt))))
    if (days.size >= 2 && strength.every(e => e.rpe !== undefined && e.rpe <= 6 && readinessEvidence(e))) stage = Math.min(3, stage+1)
  }
  return stage
}

const byId = new Map(exerciseLibrary.map(e => [e.id, e]))
export function needsStrengthRecovery(logs: WorkoutLog[], member: MemberId, date = new Date()): boolean {
  const yesterday = new Date(date); yesterday.setDate(yesterday.getDate() - 1)
  const days = [dateKey(date), dateKey(yesterday)]
  return logs.some(log => {
    if (log.memberId !== member || !days.includes(dateKey(new Date(log.completedAt)))) return false
    const strengthDay = questKind(log.workoutId,log.workoutKind) === 'strength'
    return strengthDay && (!log.exerciseIds?.length || log.exerciseIds.some(id => byId.get(id)?.kind === 'strength'))
  })
}

export function hasReadiness(id: string, logs: WorkoutLog[]): boolean {
  const relevant = logs.filter(log => log.exerciseIds?.includes(id) || log.performance?.some(entry => entry.exerciseId === id) ||
    log.execution?.movements.some(movement => movement.exercise.id === id || movement.original.id === id))
  const latest = [...relevant].sort((a,b) => b.completedAt.localeCompare(a.completedAt))[0]
  if (!latest || !readinessEvidence(latest,id)) return false
  const days = new Set(relevant.filter(log => readinessEvidence(log,id)).map(log => dateKey(new Date(log.completedAt))))
  return days.size >= 2
}
export function permitted(exercise: Exercise, prefs: TrainingPreferences, logs: WorkoutLog[] = []): boolean {
  const item = catalogById.get(exercise.id)
  if (!item || !item.local || !item.eligible || item.review !== 'curated' || !item.difficulty || !item.movementPattern || !item.trackingType || !item.primary.length) return false
  if (prefs.painReported || prefs.excludedExerciseIds.includes(item.id) || prefs.exerciseRules[item.id]?.excluded || (item.local.details && prefs.limitedPatterns.includes(item.local.details.pattern))) return false
  const bodyText = [item.region ?? '', ...item.primary, ...item.secondary, item.local?.focus ?? ''].join(' ').toLowerCase()
  const regionTerms: Record<LimitedArea, string[]> = {
    knees:['knee','quadriceps','quads'], hips:['hip','glute','hamstring','adductor'], back:['back','spinal','trunk','core'],
    shoulders:['shoulder','deltoid','chest','upper back'], ankles:['ankle','calf','shin','foot'], wrists:['wrist','forearm','hand'],
  }
  if (prefs.limitedAreas.some(area => regionTerms[area].some(term => bodyText.includes(term)))) return false
  if (!item.local.requires.every(e => usableEquipment(prefs).includes(e))) return false
  if (!item.impact || (!prefs.impact && !['none', 'low'].includes(item.impact))) return false
  if (item.id === 'mountain-climbers' && !prefs.impact) return false
  const details = item.local.details
  const difficulty = item.difficulty
  if (difficulty !== 'beginner' && prefs.level !== 'experienced' && !hasReadiness(item.id, logs)) return false
  if ((difficulty === 'advanced' || difficulty === 'expert') && !prefs.exerciseRules[item.id]?.ready) return false
  if (details && !details.prerequisites.every(id => hasReadiness(id, logs))) return false
  return true
}
export function explicitlyLinked(a: Exercise, b: Exercise) {
  return [...a.details?.regressions ?? [], ...a.details?.progressions ?? []].includes(b.id) ||
    [...b.details?.regressions ?? [], ...b.details?.progressions ?? []].includes(a.id)
}
export function alternativesFor(exercise: Exercise, prefs: TrainingPreferences, excluded: string[], logs: WorkoutLog[] = []): Exercise[] {
  const original = byId.get(exercise.id)
  if (!original) return []
  return exerciseLibrary.filter(candidate =>
    explicitlyLinked(original, candidate) &&
    candidate.id !== original.id && !excluded.includes(candidate.id) && permitted(candidate, prefs, logs)
  ).sort((a,b) => {
    const preference = Number(!!prefs.exerciseRules[b.id]?.favorite) - Number(!!prefs.exerciseRules[a.id]?.favorite)
    if (preference) return preference
    const easier = original.details?.regressions ?? []
    return Number(easier.includes(b.id)) - Number(easier.includes(a.id))
  })
}
