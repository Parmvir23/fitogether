import { workoutMovements as exerciseLibrary } from './catalog'
export { workoutMovements as exerciseLibrary, localGuides as guideLibrary } from './catalog'
import type { MovementPattern } from './exerciseDetails'
import { normalizeAvatarId, type AvatarId } from './avatars'
import type { Exercise, ExerciseKind, MemberId, WorkoutLog, WorkoutPlan } from './domain'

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
export interface EquipmentItem { id: string; name: string; type: Equipment | 'other' }
export interface ExerciseRule {
  favorite?: boolean
  excluded?: boolean
  reason?: string
  replacementId?: string
  ready?: boolean
}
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
  goal: 'balanced' | 'strength' | 'mobility' | 'conditioning'
  limitedPatterns: MovementPattern[]
}
export const defaultPreferences: TrainingPreferences = { avatarId: null, workoutView: 'cards', equipment: [], equipmentItems: [], level: 'regular', minutes: 30, impact: false, hiit: false, power: false, exerciseRules: {}, goal: 'balanced', limitedPatterns: [] }
export function readPreferences(value: unknown): TrainingPreferences {
  if (!value || typeof value !== 'object') return { ...defaultPreferences }
  const p = value as Partial<TrainingPreferences>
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
    exerciseRules: p.exerciseRules && typeof p.exerciseRules === 'object' && !Array.isArray(p.exerciseRules)
      ? Object.fromEntries(Object.entries(p.exerciseRules).filter(([id, rule]) => /^[a-z0-9-]{1,80}$/.test(id) && rule && typeof rule === 'object').map(([id, rule]) => [id, {
        favorite: rule.favorite === true, excluded: rule.excluded === true, ready: rule.ready === true,
        reason: typeof rule.reason === 'string' ? rule.reason.slice(0, 80) : undefined,
        replacementId: typeof rule.replacementId === 'string' ? rule.replacementId.slice(0, 80) : undefined,
      }])) : {},
    goal: p.goal === 'strength' || p.goal === 'mobility' || p.goal === 'conditioning' ? p.goal : 'balanced',
    limitedPatterns: Array.isArray(p.limitedPatterns) ? p.limitedPatterns.filter((v): v is MovementPattern => typeof v === 'string' && movementPatterns.includes(v as MovementPattern)) : [],
  }
}
export const movementPatterns: MovementPattern[] = ['elbow-flexion','horizontal-push','vertical-push','horizontal-pull','vertical-pull','squat','hinge','lunge','anti-extension','anti-rotation','anti-lateral','spinal-stability','trunk-flexion','hip-mobility','spine-mobility','ankle','shoulder','wrist','balance','coordination','functional','flexibility','conditioning','power']
export function availableEquipment(prefs: TrainingPreferences): Equipment[] {
  return [...new Set([...prefs.equipment, ...prefs.equipmentItems.flatMap(item => item.type === 'other' ? [] : [item.type])])]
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
    const strength = entries.filter(e => [1,3,5].includes(Number(e.workoutId.split('-').slice(-1)[0])))
    const days = new Set(strength.map(e => dateKey(new Date(e.completedAt))))
    if (days.size >= 2 && strength.every(e => e.rpe !== undefined && e.rpe <= 6 && e.performance?.some(p => p.controlled && p.comfortable))) stage = Math.min(3, stage+1)
  }
  return stage
}

const byId = new Map(exerciseLibrary.map(e => [e.id, e]))
function intervalRounds(prefs: TrainingPreferences, stage: number) {
  return Math.min(8, Math.max(2, Math.round(prefs.minutes / 10) + 2) + stage)
}
function withDose(id: string, prefs: TrainingPreferences, stage: number, logs: WorkoutLog[] = []): Exercise {
  const e = byId.get(id)!
  const base = prefs.level === 'starting' ? 1 : prefs.level === 'experienced' ? 3 : 2
  const ready = hasReadiness(id, logs) ? Math.min(2, Math.max(1, stage)) : 0
  const sets = Math.min(5, base + (prefs.goal === 'strength' && ready > 0 ? 1 : 0) + (ready >= 2 ? 1 : 0) + (prefs.minutes >= 35 ? 1 : 0) + (prefs.minutes >= 50 ? 1 : 0))
  const reps = Math.min(14, 7 + (prefs.level === 'starting' ? 0 : prefs.level === 'experienced' ? 3 : 1) + ready * 2)
  const seconds = 15 + ready * 5 + (prefs.level === 'experienced' ? 5 : 0)
  let prescription = `${sets} × ${reps} reps`
  if (e.dose === 'side') prescription = `${sets} × ${reps} each side`
  if (e.dose === 'hold-side') prescription = `${sets} × ${seconds} sec each side`
  if (e.dose === 'hold') prescription = `${sets} × ${seconds} sec hold`
  if (e.dose === 'stretch') prescription = `1 × ${seconds} sec each side`
  if (e.dose === 'interval') prescription = `${intervalRounds(prefs, stage)} rounds · ${20 + stage*5} sec work / 40 sec easy`
  return { ...e, prescription, duration: e.dose === 'interval' ? 'Intervals' : 'Rest as needed' }
}

export function buildTrainingWeek(prefs: TrainingPreferences, logs: WorkoutLog[], member: MemberId, date = new Date()): WorkoutPlan[] {
  const stage = trainingStage(logs, member, date)
  const available = availableEquipment(prefs)
  const has = (item: Equipment) => available.includes(item)
  const squat = has('kettlebell') ? 'kettlebell-goblet-squat' : has('dumbbells') ? 'goblet-squat' : prefs.level === 'starting' ? 'box-squat' : 'bodyweight-squat'
  const pull = has('band') ? 'band-row' : has('dumbbells') && has('bench') ? 'dumbbell-row' : has('kettlebell') && has('bench') ? 'kettlebell-row' : 'prone-w-raise'
  const verticalPull = has('band') && has('anchor') ? 'band-lat-pulldown' : undefined
  const push = prefs.level === 'starting' ? 'wall-push-up' : prefs.level === 'experienced' ? 'push-up' : 'incline-push-up'
  const weightedPush = has('dumbbells') ? 'dumbbell-floor-press' : has('band') && has('anchor') ? 'band-chest-press' : push
  const single = has('step') ? 'step-ups' : has('dumbbells') && prefs.level === 'experienced' ? 'dumbbell-reverse-lunge' : 'reverse-lunge'
  const interval = 'step-jack'
  const personalLogs = logs.filter(l => l.memberId === member)
  const canHiit = prefs.hiit && prefs.level !== 'starting' &&
    hasReadiness(interval, personalLogs)
  const warm = ['ankle-rocks','thoracic-rotations']
  const strengthA = [squat,'glute-bridge',weightedPush,pull,'dead-bug','wall-tibialis-raise','wrist-extensor-stretch']
  const hinge = has('dumbbells') ? 'dumbbell-romanian-deadlift' : has('kettlebell') ? 'kettlebell-romanian-deadlift' : 'bodyweight-good-mornings'
  const shoulder = has('band') && has('anchor') ? 'band-external-rotation' : has('dumbbells') && has('bench') ? 'dumbbell-shoulder-press' : has('kettlebell') ? 'kettlebell-press' : 'scap-push-ups'
  const strengthB = [hinge,single,...(verticalPull ? [verticalPull] : []),push,shoulder,'knee-side-plank','side-lying-leg-raise']
  const strengthC = [...(prefs.power && permitted(byId.get('fast-chair-stand')!, prefs, personalLogs) ? ['fast-chair-stand'] : []),squat,hinge,push,pull,'wall-sit',has('dumbbells') ? 'dumbbell-wrist-curl' : 'bird-dog',has('step') ? 'calf-raises' : 'supported-calf-raise']
  const unique = (ids: string[]) => [...new Set(ids)]
  const make = (day: number, title: string, kind: ExerciseKind, focus: string, ids: string[]): WorkoutPlan => {
    const limit = kind === 'cardio'
      ? (prefs.minutes <= 20 ? 3 : prefs.minutes <= 25 ? 4 : prefs.minutes <= 30 ? 5 : prefs.minutes <= 35 ? 6 : 7)
      : (prefs.minutes <= 15 ? 4 : prefs.minutes <= 20 ? 5 : prefs.minutes <= 25 ? 6 : prefs.minutes <= 30 ? 7 : prefs.minutes <= 35 ? 8 : 9)
    // Start with targeted movement prep, then the main work.
    const compactIds = prefs.minutes <= 15 && day === 1
      ? [squat, weightedPush, pull, 'dead-bug', ...ids] : ids
    const priorities = kind === 'strength' && prefs.goal === 'mobility'
      ? [warm[day % 2]!, 'cat-cow', ...compactIds]
      : kind === 'strength' && prefs.goal === 'conditioning'
      ? [warm[day % 2]!, ...compactIds.slice(0, 4), interval, ...compactIds.slice(4)]
      : [warm[day % 2]!, ...compactIds, ...warm]
    const selected = unique(priorities).slice(0, limit)
    const yesterday = new Date(date); yesterday.setDate(yesterday.getDate() - 1)
    const recentStrain = day === date.getDay() && personalLogs.some(l =>
      dateKey(new Date(l.completedAt)) === dateKey(yesterday) && (l.discomfort || (l.rpe ?? 0) >= 8))
    const recovery = kind === 'strength' && recentStrain
    const permittedIds = selectPermitted(recovery ? ['cat-cow','ankle-rocks','thoracic-rotations','single-leg-balance'] : selected, prefs, personalLogs)
    const guidance = kind === 'cardio'
      ? (canHiit ? 'Warm up for 3–5 minutes. During intervals aim for a challenging 7–8/10 effort, then recover until breathing settles. Cool down for 3 minutes.' : 'Warm up for 3–5 minutes. Keep intervals at a conversational effort; slow down during recovery. Cool down for 3 minutes.')
      : kind === 'strength' ? 'Move with control. Rest 60–90 seconds between sets, or longer if needed. Choose resistance that leaves a few good reps in reserve.'
      : 'Move slowly through a comfortable range and breathe normally. Take breaks whenever needed.'
    const equipmentNote = kind === 'strength' && pull === 'prone-w-raise'
      ? ' No horizontal pull equipment is selected; the prone W raise trains shoulder control. Add a band or row station for rows.' : ''
    const omissionNote = permittedIds.length < selected.length && !recovery ? ' Some movements were omitted because no compatible option meets your preferences.' : ''
    const verticalNote = day === 3 && !verticalPull ? ' Add a secure pulldown station or anchored band for vertical pulling.' : ''
    return { id: `training-${dateKey(weekStart(date))}-${day}`, title: recovery ? 'Recovery & mobility' : title, kind: recovery ? 'recovery' : kind, duration: prefs.minutes, focus: recovery ? 'Easy movement · recovery' : focus, day, guidance: recovery ? 'Recent effort or discomfort suggests an easy day. Rest if needed; seek guidance for concerning symptoms.' : guidance + equipmentNote + verticalNote + omissionNote, exercises: permittedIds.map(id => {
      const exercise = withDose(id, prefs, stage, personalLogs)
      if (!recovery && kind === 'cardio' && id === interval && canHiit) {
        return { ...exercise, prescription: `${intervalRounds(prefs, stage)} rounds · 20 sec work / 60 sec easy` }
      }
      return exercise
    }) }
  }
  return [
    make(0,'Mobility & recovery','recovery','Hips · spine · wrists',['ankle-rocks','thoracic-rotations','kneeling-hip-flexor-stretch','wrist-extensor-stretch','wrist-flexor-stretch']),
    make(1,'Full-body strength A','strength','Squat · push · pull · core',strengthA),
    make(2,'Conditioning intervals','cardio','Heart · ankles · coordination',[interval,'lateral-step','bird-dog','wall-tibialis-raise','side-lying-leg-raise','wrist-flexor-stretch', ...(prefs.impact && prefs.level !== 'starting' ? ['mountain-climbers'] : [])]),
    make(3,'Full-body strength B','strength','Hinge · single leg · shoulders',strengthB),
    make(4,'Joint mobility & control','mobility','Hips · ankles · spine · wrists',['thoracic-rotations','ankle-rocks','single-leg-balance','side-lying-leg-raise','bird-dog','kneeling-hip-flexor-stretch','wrist-flexor-stretch']),
    make(5,'Full-body strength C','strength','Legs · back · shoulders · core',strengthC),
    make(6,'Aerobic intervals & core','cardio','Heart · core · hips',[interval,'dead-bug','side-lying-leg-raise','wall-sit','wrist-flexor-stretch',...(has('dumbbells') ? ['suitcase-carry'] : [])]),
  ]
}

export function needsStrengthRecovery(logs: WorkoutLog[], member: MemberId, date = new Date()): boolean {
  const yesterday = new Date(date); yesterday.setDate(yesterday.getDate() - 1)
  const days = [dateKey(date), dateKey(yesterday)]
  return logs.some(log => {
    if (log.memberId !== member || !days.includes(dateKey(new Date(log.completedAt)))) return false
    const strengthDay = log.workoutId.startsWith('training-')
      ? [1,3,5].includes(Number(log.workoutId.split('-').slice(-1)[0]))
      : /strength|full-body/.test(log.workoutId)
    return strengthDay && (!log.exerciseIds?.length || log.exerciseIds.some(id => byId.get(id)?.kind === 'strength'))
  })
}

export function hasReadiness(id: string, logs: WorkoutLog[]): boolean {
  const latest = [...logs].filter(l => l.exerciseIds?.includes(id) || l.performance?.some(p => p.exerciseId === id))
    .sort((a,b) => Date.parse(b.completedAt) - Date.parse(a.completedAt))[0]
  if (latest && (latest.discomfort || (latest.rpe ?? 10) > 7 || !latest.performance?.some(p => p.exerciseId === id && p.controlled && p.comfortable))) return false
  const days = new Set(logs.filter(l => !l.discomfort && l.rpe !== undefined && l.rpe <= 7 &&
    l.performance?.some(p => p.exerciseId === id && p.controlled && p.comfortable))
    .map(l => dateKey(new Date(l.completedAt))))
  return days.size >= 2
}
export function permitted(exercise: Exercise, prefs: TrainingPreferences, logs: WorkoutLog[] = []): boolean {
  const item = byId.get(exercise.id)
  if (!item || prefs.exerciseRules[item.id]?.excluded || (item.details && prefs.limitedPatterns.includes(item.details.pattern))) return false
  if (!item.requires.every(e => availableEquipment(prefs).includes(e))) return false
  if (item.id === 'mountain-climbers' && !prefs.impact) return false
  const details = item.details
  if (prefs.level === 'starting' && details?.difficulty === 'intermediate' && !hasReadiness(item.id, logs)) return false
  if (details && !details.prerequisites.every(id => hasReadiness(id, logs))) return false
  if (details && (details.difficulty === 'advanced' || details.difficulty === 'expert')) {
    if (!prefs.exerciseRules[item.id]?.ready) return false
  }
  return true
}
function sameObjective(a: Movement, b: Movement) {
  if (a.kind !== b.kind || a.details?.pattern !== b.details?.pattern) return false
  if ((a.dose === 'stretch') !== (b.dose === 'stretch')) return false
  if (a.dose === 'stretch') {
    const region = (e: Movement) => e.focus.toLowerCase().split(' · ')[0] ?? ''
    const areas = (e: Movement) => e.focus.toLowerCase().split(' · ').join(' ')
    const tags = ['hip','glute','calf','ankle','wrist','forearm','shoulder','chest','lat','hamstring','quadriceps','thigh','back']
    return tags.some(t => region(a).includes(t) && areas(b).includes(t))
  }
  return true
}
export function alternativesFor(exercise: Exercise, prefs: TrainingPreferences, stage: number, excluded: string[], logs: WorkoutLog[] = []): Exercise[] {
  const original = byId.get(exercise.id)
  if (!original) return []
  return exerciseLibrary.filter(candidate =>
    sameObjective(original, candidate) &&
    candidate.id !== original.id && !excluded.includes(candidate.id) && permitted(candidate, prefs, logs)
  ).sort((a,b) => {
    const preference = Number(!!prefs.exerciseRules[b.id]?.favorite) - Number(!!prefs.exerciseRules[a.id]?.favorite)
    if (preference) return preference
    const easier = original.details?.regressions ?? []
    return Number(easier.includes(b.id)) - Number(easier.includes(a.id))
  })
    .map(candidate => withDose(candidate.id, prefs, stage, logs))
}
function selectPermitted(ids: string[], prefs: TrainingPreferences, logs: WorkoutLog[]): string[] {
  const selected: string[] = []
  for (const id of ids) {
    const item = byId.get(id)
    if (!item) continue
    const preferred = prefs.exerciseRules[id]?.replacementId
    const replacement = preferred ? byId.get(preferred) : undefined
    if (replacement && sameObjective(item, replacement) &&
      permitted(replacement, prefs, logs) && !selected.includes(replacement.id)) {
      selected.push(replacement.id); continue
    }
    if (permitted(item, prefs, logs) && !selected.includes(id)) { selected.push(id); continue }
    const alternative = alternativesFor(item, prefs, 0, [...selected, ...ids], logs)[0]
    if (alternative) selected.push(alternative.id)
  }
  return selected
}
