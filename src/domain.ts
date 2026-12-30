import type { ExerciseDetails } from './exerciseDetails'
export type MemberId = 'you' | 'wife' | 'parent-a' | 'parent-b'
export type ExerciseKind = 'strength' | 'mobility' | 'balance' | 'cardio' | 'recovery'
export type SessionState = 'planned' | 'completed' | 'skipped'

export interface FamilyMember {
  id: MemberId
  name: string
  relation: string
  age?: number
  focus: string
  level: string
  color: string
  initials: string
  weeklyGoal: number
}

export interface Exercise {
  id: string
  name: string
  kind: ExerciseKind
  duration: string
  prescription: string
  focus: string
  cue: string
  easier: string
  harder: string
  equipment: string
  details?: ExerciseDetails
  demonstration?: { id: keyof typeof import('./demoCatalog.json').clips }
  trackingUnit?: 'reps' | 'seconds'
  workSets?: number
  plannedSeconds?: number
  loadGuide?: string
  progressionTarget?: {
    unit?: import('./workoutPerformance').ResultUnit
    resistance?: import('./workoutPerformance').Resistance
    amount?: number
    originalRange?: [number,number]
    load?: { value:number; unit:'lb'|'kg' }
    band?: string
    technique?: string
  }
}

export interface WorkoutPlan {
  id: string
  title: string
  kind: ExerciseKind
  duration: number
  focus: string
  exercises: Exercise[]
  day: number
  guidance?: string
  estimatedMinutes?: number
  sessionType?: import('./training').SessionType
  optionalExercises?: Exercise[]
  warmup?: string
  cooldown?: string
  restPeriod?: string
  programId?: string
  programVersion?: number
}

export interface PerformanceEntry {
  exerciseId: string
  unit: 'reps' | 'seconds'
  sets?: number
  amount?: number
  weight?: number
  weightUnit: 'lb' | 'kg'
  controlled?: boolean
  comfortable?: boolean
  supported?: boolean
}

export interface WorkoutLog {
  id: string
  memberId: MemberId
  workoutId: string
  completedAt: string
  rpe?: number
  discomfort?: boolean
  workoutKind?: ExerciseKind
  sessionType?: WorkoutPlan['sessionType']
  exerciseIds?: string[]
  performance?: PerformanceEntry[]
  execution?: import('./workoutPerformance').WorkoutExecution
  programId?: string | null
  programVersion?: number | null
}

export interface AppData {
  version: 1
  memberId: MemberId
  logs: WorkoutLog[]
}

export const members: FamilyMember[] = [
  { id: 'you', name: 'Parm', relation: 'You', age: 30, focus: 'Strength · athleticism · mobility', level: 'Building a base', color: '#bf664d', initials: 'P', weeklyGoal: 5 },
  { id: 'wife', name: 'Wife', relation: 'Partner', focus: 'Strength · mobility · energy', level: 'Building a base', color: '#bd8a40', initials: 'W', weeklyGoal: 4 },
  { id: 'parent-a', name: 'Parent 1', relation: 'Family', focus: 'Leg strength · balance · mobility', level: 'Starting steady', color: '#678a70', initials: '1', weeklyGoal: 4 },
  { id: 'parent-b', name: 'Parent 2', relation: 'Family', focus: 'Functional strength · walking', level: 'Starting steady', color: '#6e82a0', initials: '2', weeklyGoal: 4 },
]

export function freshData(): AppData {
  return { version: 1, memberId: 'you', logs: [] }
}

export function loadData(): AppData {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem('fitogether-data') ?? 'null')
    if (typeof saved === 'object' && saved !== null && 'version' in saved && saved.version === 1 && 'logs' in saved && Array.isArray(saved.logs) && 'memberId' in saved && typeof saved.memberId === 'string' && members.some((member) => member.id === saved.memberId)) {
      const logs = saved.logs.filter((item): item is WorkoutLog => typeof item === 'object' && item !== null && 'id' in item && typeof item.id === 'string' && 'memberId' in item && members.some((member) => member.id === item.memberId) && 'workoutId' in item && typeof item.workoutId === 'string' && 'completedAt' in item && typeof item.completedAt === 'string')
      return { version: 1, memberId: saved.memberId as MemberId, logs }
    }
  } catch { /* corrupted browser storage falls back to a clean local state */ }
  return freshData()
}

export function recommendProgress(logs: WorkoutLog[], memberId: MemberId): { label: string; detail: string; safe: boolean } {
  const recent = logs.filter((log) => log.memberId === memberId).slice(-3)
  if (recent.some((log) => log.discomfort)) return { label: 'Hold this level', detail: 'You noted discomfort. Keep the same plan and choose a comfortable variation.', safe: false }
  if (recent.length < 3) return { label: 'Build consistency', detail: 'Complete three sessions at this level before changing the plan.', safe: false }
  if (recent.every((log) => (log.rpe ?? 10) <= 6)) return { label: 'Ready for a small step', detail: 'Three comfortable sessions logged. Add 1–2 reps or a little time to one movement.', safe: true }
  return { label: 'Repeat this level', detail: 'Keep practicing until the workout feels steady and manageable.', safe: false }
}
