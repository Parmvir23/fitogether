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
  demoUrl?: string
  trackingUnit?: 'reps' | 'seconds'
  media?: { source: string; frames: 'pair' | 'hold' | 'triple' }
  illustration: 'squat' | 'mobility' | 'balance' | 'bridge' | 'walk' | 'push' | 'deadbug' | 'hip-hinge' | 'ankle-mobility' | 'hip-flexor' | 'calf-raise' | 'seated-hip'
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
  exerciseIds?: string[]
  performance?: PerformanceEntry[]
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

const ex = (id: string, name: string, kind: ExerciseKind, prescription: string, duration: string, focus: string, cue: string, illustration: Exercise['illustration'], easier = 'Make the range smaller', harder = 'Add a little time or control', equipment = 'None'): Exercise => ({ id, name, kind, prescription, duration, focus, cue, illustration, easier, harder, equipment })

const adultStrength = [
  ex('sit-to-stand', 'Sit to stand', 'strength', '2 × 8 reps', '4 min', 'Quads · glutes', 'Stand tall from a sturdy chair; lower with control.', 'squat', 'Use your hands lightly for support', 'Pause for 2 seconds before standing', 'Sturdy chair'),
  ex('bridge', 'Glute bridge', 'strength', '2 × 10 reps', '4 min', 'Glutes · hips', 'Press through your feet and lift hips only as high as comfortable.', 'bridge'),
  ex('calf-raise', 'Supported calf raise', 'strength', '2 × 10 reps', '3 min', 'Calves · ankles', 'Hold a counter or sturdy rail. Rise onto your toes smoothly; use a low step only if it feels stable.', 'calf-raise', 'Keep both feet on the floor and lift a little less', 'Use a low step to lower heels slightly, holding support', 'Counter; low step optional'),
  ex('hip-mobility', 'Seated hip rotation', 'mobility', '6 each side', '3 min', 'Hips · lower back', 'Sit on the floor with both legs comfortably bent. Gently turn your knees to one side, return to center, then switch; stay tall and do not force the range.', 'seated-hip', 'Sit on a firm chair and open one knee at a time', 'Pause briefly at each comfortable side', 'Floor space or firm chair'),
]

const activeStrength = [
  ex('squat', 'Tempo squat', 'strength', '3 × 10 reps', '5 min', 'Quads · glutes · core', 'Lower for 3 counts, keep feet grounded, then stand smoothly.', 'squat', 'Squat to a chair', 'Add 1–2 reps per set'),
  ex('push-up', 'Incline push-up', 'strength', '3 × 8 reps', '5 min', 'Chest · shoulders · arms', 'Keep your body in one line and lower your chest toward a stable surface.', 'push', 'Use a higher surface', 'Lower the incline slightly'),
  ex('bridge-active', 'Glute bridge weight shift', 'strength', '2 × 8 each', '4 min', 'Glutes · hamstrings', 'Keep both feet down and hips level. Gently shift more pressure into one foot, then return evenly.', 'bridge'),
  ex('dead-bug', 'Dead bug', 'strength', '2 × 8 each', '4 min', 'Core · coordination', 'Move opposite arm and leg while keeping your back comfortable.', 'deadbug'),
  ex('ankle', 'Half-kneeling ankle rocks', 'mobility', '8 each side', '3 min', 'Ankles · calves', 'Kneel on a cushion with one foot forward. Keep the front heel down and gently guide the knee toward the toes.', 'ankle-mobility', 'Use a smaller range and hold a counter for support', 'Move the knee a little farther while keeping the heel down', 'Cushion optional'),
]

const movement = [
  { ...ex('warmup-ankle', 'Ankle rocks', 'mobility', '8 each side', '3 min', 'Ankles · calves', 'Guide your front knee forward with the heel down.', 'ankle-mobility'), media: { source: 'ankle-rocks', frames: 'pair' as const } },
  ex('heel-toe', 'Supported balance walk', 'balance', '3 × 20 sec', '3 min', 'Balance · coordination', 'Walk slowly beside a counter, taking comfortable steps and staying close enough to reach support.', 'walk', 'Take shorter steps and keep both hands close to support', 'Reduce hand support only if you feel steady', 'Counter or wall'),
  ex('hip-hinge', 'Bodyweight good morning', 'mobility', '8 reps', '3 min', 'Hips · hamstrings · back', 'Stand tall with hands lightly behind your head. Soften your knees, push your hips back, keep your back long, then stand tall again.', 'hip-hinge', 'Make the hip movement smaller', 'Pause briefly when hips are back', 'None'),
  ex('walk', 'Brisk walk', 'cardio', '10–20 min', '12 min', 'Heart · legs · stamina', 'Choose a pace where talking is possible but feels purposeful.', 'walk', 'Shorten the walk', 'Add 2 minutes', 'Comfortable shoes'),
]

export const plans: WorkoutPlan[] = [
  { id: 'strength-a', title: 'Lower-body strength', kind: 'strength', duration: 22, focus: 'Leg strength · hips · balance', exercises: adultStrength, day: 1 },
  { id: 'walk-mobility', title: 'Walk & mobility', kind: 'mobility', duration: 20, focus: 'Easy movement · range of motion', exercises: movement, day: 2 },
  { id: 'full-body', title: 'Full-body strength', kind: 'strength', duration: 25, focus: 'Everyday strength · core', exercises: adultStrength, day: 3 },
  { id: 'balance-walk', title: 'Balance & walking', kind: 'balance', duration: 20, focus: 'Steadiness · walking stamina', exercises: movement, day: 4 },
  { id: 'strength-b', title: 'Strength & stability', kind: 'strength', duration: 22, focus: 'Legs · hips · posture', exercises: adultStrength, day: 5 },
  { id: 'recovery', title: 'Gentle recovery', kind: 'recovery', duration: 15, focus: 'Restore · reset', exercises: movement.slice(0, 3), day: 0 },
  { id: 'strength-c', title: 'Full-body strength', kind: 'strength', duration: 30, focus: 'Strength · mobility · core', exercises: activeStrength, day: 1 },
  { id: 'coordination', title: 'Coordination & conditioning', kind: 'balance', duration: 25, focus: 'Balance · rhythm · stamina', exercises: movement, day: 2 },
  { id: 'strength-d', title: 'Full-body strength B', kind: 'strength', duration: 30, focus: 'Push · core · hips', exercises: activeStrength, day: 3 },
  { id: 'mobility-cardio', title: 'Mobility & aerobic', kind: 'mobility', duration: 25, focus: 'Joint range · easy cardio', exercises: movement, day: 4 },
  { id: 'strength-e', title: 'Full-body strength C', kind: 'strength', duration: 35, focus: 'Strength · control · capacity', exercises: activeStrength, day: 5 },
  { id: 'athletic', title: 'Athletic movement', kind: 'cardio', duration: 30, focus: 'Coordination · endurance', exercises: [...movement, ...activeStrength.slice(0, 1)], day: 6 },
]

export function planFor(member: FamilyMember, day: number): WorkoutPlan | undefined {
  const active = member.id === 'you' || member.id === 'wife'
  const plan = plans.find((item) => item.day === day && (active ? ['strength-c', 'coordination', 'strength-d', 'mobility-cardio', 'strength-e', 'athletic', 'recovery'].includes(item.id) : ['strength-a', 'walk-mobility', 'full-body', 'balance-walk', 'strength-b', 'recovery'].includes(item.id)))
  return plan
}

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
