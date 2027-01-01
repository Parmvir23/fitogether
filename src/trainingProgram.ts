import type { MemberId, WorkoutLog, WorkoutPlan } from './domain'
import { permitted, readPreferences, trainingStage, validateTrainingProfile, weekStart, type TrainingPreferences } from './training'

import { constructSession, planMinutes, scheduleSessions, sessionsOverlap } from './sessionPlanning'

export const programWeeks = 4
export const generatorVersion = 'fitogether-rules-2'
export const internalSeed = 'fitogether-v2'
export type ProgramStatus = 'draft' | 'active' | 'archived'
export interface TrainingProgramWeek { number: number; sessions: WorkoutPlan[] }
export interface TrainingProgram {
  id: string
  status: ProgramStatus
  generatorVersion: string
  version: number
  seed: string
  startDate: string
  settingsSnapshot: TrainingPreferences
  stageAtGeneration: number
  weeks: TrainingProgramWeek[]
  warnings: string[]
  weeklyVolume?: Record<string,number>
  activatedAt?: string
  revision?: {
    parentId:string; effectiveOn:string; kind:'review'|'undo'; evidenceIds:string[]
    explanations?: Array<{exerciseId:string; name:string; change:string; reason:string}>
  }
}
export interface ProgramGenerationResult { program?: TrainingProgram; errors: string[]; warnings: string[] }

export function stableUuid(value: string) {
  const hash = (seed: number) => {
    let h = seed >>> 0
    for (let i = 0; i < value.length; i++) { h ^= value.charCodeAt(i); h = Math.imul(h, 16777619) }
    return (h >>> 0).toString(16).padStart(8, '0')
  }
  const raw = [hash(2166136261), hash(2246822519), hash(3266489917), hash(668265263)].join('')
  return `${raw.slice(0,8)}-${raw.slice(8,12)}-5${raw.slice(13,16)}-a${raw.slice(17,20)}-${raw.slice(20,32)}`
}

function programPreferences(prefs: TrainingPreferences) {
  const { progression: _progression, declinedReviews: _declinedReviews, ...snapshot } = readPreferences(prefs)
  return { ...snapshot, avatarId: null, workoutView: 'cards' as const }
}

export function matchesProgramPreferences(program: TrainingProgram, prefs: TrainingPreferences) {
  const normalize = (value: TrainingPreferences) => JSON.stringify({
    ...programPreferences(value), trainingDays: [...value.trainingDays].sort((a,b) => a-b),
  }, (_key, entry: unknown) => entry && typeof entry === 'object' && !Array.isArray(entry)
    ? Object.fromEntries(Object.entries(entry).sort(([a],[b]) => a.localeCompare(b))) : entry)
  return normalize(program.settingsSnapshot) === normalize(prefs)
}

function movementPlanNotes(sessions: WorkoutPlan[]) {
  const warnings: string[] = []
  if (sessions.some(session => session.kind === 'strength')) {
    const movements = sessions.flatMap(session => [...session.exercises, ...session.optionalExercises ?? []])
    const hasRow = movements.some(e => e.details?.pattern === 'horizontal-pull' && e.id !== 'prone-w-raise')
    const hasPulldown = movements.some(e => e.details?.pattern === 'vertical-pull')
    if (!hasRow && !hasPulldown) {
      warnings.push('Your equipment and plan settings leave out rows and pulldowns. Add dumbbells or a band for rows, or a band with a secure overhead anchor for pulldowns. If you have that equipment, review your exercise limits or allow more time.')
    } else if (!hasPulldown) {
      warnings.push('This plan includes rows. It leaves out overhead pulling, such as a pulldown, with your current equipment and plan settings. Add a band with a secure overhead anchor if available, or review your limits and session length.')
    } else if (!hasRow) {
      warnings.push('This plan includes pulldowns. To add a row, check that your equipment includes dumbbells or a band and that your limits and session length allow it.')
    }
    if (!movements.some(e => e.details?.pattern === 'vertical-push')) {
      warnings.push('This plan leaves out overhead pressing. To include it, review your equipment, exercise limits and session length.')
    }
  }
  return warnings
}

export function programPlanNotes(program: TrainingProgram) {
  const legacy = 'The main sessions have no '
  return program.warnings.some(warning => warning.startsWith(legacy))
    ? [...movementPlanNotes(program.weeks.flatMap(week => week.sessions)), ...program.warnings.filter(warning => !warning.startsWith(legacy))]
    : program.warnings
}

export function generateTrainingProgram(
  prefs: TrainingPreferences,
  logs: WorkoutLog[],
  memberId: MemberId,
  seed: string,
  startDate = new Date(),
  profileScope = memberId as string,
): ProgramGenerationResult {
  const errors = validateTrainingProfile(prefs)
  if (prefs.painReported) errors.push('Program generation is paused because you reported pain or a significant movement limitation. Fitogether does not prescribe exercises to treat pain.')
  const cleanSeed = seed.trim().slice(0, 80)
  if (!cleanSeed) errors.push('Enter a non-empty generation seed.')
  if (errors.length) return { errors, warnings: [] }

  const personalLogs = logs.filter(log => log.memberId === memberId)
  const schedule = scheduleSessions(prefs)
  if (!schedule.types) return { errors:[schedule.error!], warnings:[] }
  const weeklyVolume: Record<string,number> = {}
  const prepared = schedule.types.map((type,index) => constructSession(type,schedule.days[index]!,prefs,personalLogs,weeklyVolume,schedule.types!.slice(0,index).filter(previous => previous === type).length))
  const problems = [...new Set(prepared.flatMap(result => result.error ? [result.error] : []))]
  if (problems.length) return { errors:problems, warnings:[] }
  const sessions = prepared.flatMap(result => result.plan ? [result.plan] : [])
  const warnings: string[] = []
  warnings.push(...movementPlanNotes(sessions))
  const unmodeledEquipment = prefs.equipmentItems.filter(item => item.type === 'other').map(item => item.name.trim()).filter(Boolean)
  if (unmodeledEquipment.length) warnings.push(`${unmodeledEquipment.join(', ')} ${unmodeledEquipment.length === 1 ? 'is' : 'are'} saved in your equipment list, but no reviewed exercise is currently mapped to ${unmodeledEquipment.length === 1 ? 'it' : 'them'}; the program will not prescribe it.`)
  if (prefs.location === 'outdoors') warnings.push('Outdoor sessions use only equipment you marked as available; check the surface and setup before starting.')
  const snapshot = programPreferences(prefs)
  const programStartDate = localDateKey(startDate)
  const id = stableUuid(JSON.stringify({ seed:cleanSeed, startDate:programStartDate, profileScope, memberId, version:generatorVersion, prefs:snapshot, sessions:sessions.map(session => session.exercises.map(exercise => [exercise.id, exercise.prescription])) }))
  const stage = trainingStage(personalLogs, memberId, startDate)
  const weeks: TrainingProgramWeek[] = Array.from({ length: programWeeks }, (_, weekIndex) => ({
    number: weekIndex + 1,
    sessions: sessions.map(plan => ({
      ...plan, id:`program-${id}-w${weekIndex + 1}-d${plan.day}`, programId:id, programVersion:1,
    })),
  }))
  const program: TrainingProgram = {
    id, status:'draft', generatorVersion, version:1, seed:cleanSeed, startDate:programStartDate,
    settingsSnapshot:snapshot, stageAtGeneration:stage, weeks, warnings, weeklyVolume,
  }
  return { program, errors:[], warnings }
}

export function copyProgramDraft(program: TrainingProgram, id: string, version: number): TrainingProgram {
  return {...program,id,version,status:'draft',activatedAt:undefined,weeks:program.weeks.map(week => ({
    ...week,sessions:week.sessions.map(session => ({
      ...session,id:`program-${id}-w${week.number}-d${session.day}`,programId:id,programVersion:version,
    })),
  }))}
}

export function matchesTrainingDays(program: TrainingProgram, prefs: Pick<TrainingPreferences, 'trainingDays' | 'weeklyFrequency'>) {
  return program.weeks.every(({ sessions }) => sessions.length === prefs.weeklyFrequency &&
    new Set(sessions.map(session => session.day)).size === sessions.length &&
    sessions.every(session => prefs.trainingDays.includes(session.day)))
}

export function validateTrainingProgram(program: TrainingProgram, prefs: TrainingPreferences, logs: WorkoutLog[] = []) {
  const errors: string[] = []
  if (program.settingsSnapshot.primaryGoal !== prefs.primaryGoal || program.settingsSnapshot.level !== prefs.level) errors.push('The saved program uses a different goal or experience level.')
  if ((program.settingsSnapshot.split ?? 'auto') !== (prefs.split ?? 'auto')) errors.push('The saved program uses a different workout split.')
  if (program.weeks.length !== programWeeks) errors.push('Program must contain four weeks.')
  if (!matchesTrainingDays(program, prefs)) errors.push('The saved schedule differs from your preferred days.')
  for (const week of program.weeks) {
    for (const session of week.sessions) {
      if (prefs.split === 'custom' && prefs.customDays?.[session.day] !== session.sessionType) errors.push('The saved session types differ from your custom schedule.')
      if (session.exercises.length < (session.sessionType === 'push' || session.sessionType === 'pull' ? 2 : 3)) errors.push(`${session.title} has too few exercises.`)
      for (const exercise of [...session.exercises,...session.optionalExercises ?? []]) if (!permitted(exercise, prefs, logs)) errors.push(`${exercise.name} no longer matches the saved profile.`)
      if (session.sessionType && week.sessions.some(other => (other.day - session.day + 7) % 7 === 1 && sessionsOverlap(session.sessionType, other.sessionType))) errors.push('Adjacent strength days train overlapping muscle groups.')
      const minutes = session.sessionType ? planMinutes(session.exercises) : session.estimatedMinutes ?? session.duration
      if (session.sessionType && session.optionalExercises?.length && planMinutes([...session.exercises,...session.optionalExercises]) > prefs.minutes) errors.push(`${session.title} accessories exceed the preferred duration.`)
      if (minutes > prefs.minutes + (session.sessionType ? 0 : 5)) errors.push(`${session.title} exceeds the preferred duration.`)
    }
  }
  return [...new Set(errors)]
}

export function localDateKey(date: Date) { return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}` }
export function dateWeekNumber(date: Date, startDate: string) {
  const [year, month, day] = startDate.split('-').map(Number)
  const start = new Date(year!, month! - 1, day!)
  start.setDate(start.getDate() - (start.getDay()+6)%7)
  const current = new Date(date); current.setHours(0,0,0,0); current.setDate(current.getDate() - (current.getDay()+6)%7)
  return Math.max(0, Math.round((Date.UTC(current.getFullYear(),current.getMonth(),current.getDate()) - Date.UTC(start.getFullYear(),start.getMonth(),start.getDate())) / 604800000))
}
export function programWeekPlans(program: TrainingProgram | undefined, date = new Date()): WorkoutPlan[] {
  const monday = weekStart(date)
  const openingWeek = program ? weekStart(new Date(`${program.startDate}T12:00:00`)) : undefined
  const weekIndex = program ? Math.min(program.weeks.length - 1, dateWeekNumber(date, program.startDate)) : 0
  const sessions = openingWeek && monday >= openingWeek ? program?.weeks[weekIndex]?.sessions ?? [] : []
  return Array.from({ length:7 }, (_, day) => {
    const session = sessions.find(item => item.day === day)
    const logId = `training-${localDateKey(monday)}-${day}`
    return session ? { ...session, id:logId, programId:program?.id, programVersion:program?.version } : {
      id:logId, title:'Rest & recovery', kind:'recovery', duration:0, estimatedMinutes:0, focus:'Recovery day', exercises:[], day,
      programId:program?.id, programVersion:program?.version, guidance:'A planned day off. Resume with the next scheduled session; there is no need to catch up.',
    }
  })
}

export function isTrainingProgram(value: unknown): value is TrainingProgram {
  if (!value || typeof value !== 'object') return false
  const item = value as Partial<TrainingProgram>
  if (typeof item.id !== 'string' || !['fitogether-rules-1', generatorVersion].includes(item.generatorVersion ?? '') || !Number.isInteger(item.version) ||
    (item.status !== 'draft' && item.status !== 'active' && item.status !== 'archived') ||
    typeof item.seed !== 'string' || !item.seed.trim() || typeof item.startDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(item.startDate) ||
    !Number.isInteger(item.stageAtGeneration) || !item.settingsSnapshot || typeof item.settingsSnapshot !== 'object' ||
    !Array.isArray(item.warnings) || !item.warnings.every(warning => typeof warning === 'string') ||
    !Array.isArray(item.weeks) || item.weeks.length !== programWeeks) return false
  return item.weeks.every((week, index) => !!week && week.number === index + 1 && Array.isArray(week.sessions) &&
    week.sessions.every(session => !!session && typeof session.id === 'string' && typeof session.title === 'string' &&
      Number.isInteger(session.day) && session.day >= 0 && session.day <= 6 && typeof session.duration === 'number' &&
      Array.isArray(session.exercises) && session.exercises.every(exercise =>
        !!exercise && typeof exercise.id === 'string' && typeof exercise.name === 'string')))
}
