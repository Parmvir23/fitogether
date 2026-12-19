import type { PerformanceEntry, WorkoutPlan } from './domain'
import { exerciseLibrary, type TrainingPreferences } from './training'

export function draftKey(family: string | undefined, member: string, workout: string) {
  return `fitogether-draft-v1:${family ?? 'local'}:${member}:${workout}`
}
function trainingSignature(prefs: TrainingPreferences) {
  const { avatarId: _avatar, workoutView: _view, ...training } = prefs
  return JSON.stringify(training)
}
export function writeDraft(key: string, prefs: TrainingPreferences, plan: WorkoutPlan, checked: string[], performance: PerformanceEntry[], rpe: number, discomfort: boolean) {
  try {
    localStorage.setItem(key, JSON.stringify({ signature: trainingSignature(prefs), exercises: plan.exercises.map(e => ({ id: e.id, prescription: e.prescription, duration: e.duration })), checked, performance, rpe, discomfort }))
  } catch { /* Storage may be unavailable on this device. */ }
}
export function readDraft(key: string, prefs: TrainingPreferences, plan: WorkoutPlan) {
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (!raw || raw.signature !== trainingSignature(prefs) || !Array.isArray(raw.exercises) || raw.exercises.length < 1 || raw.exercises.length > plan.exercises.length) return null
    const exercises = raw.exercises.map((item: { id?: unknown; prescription?: unknown; duration?: unknown }) => {
      const original = exerciseLibrary.find(e => e.id === item.id)
      if (!original || prefs.exerciseRules[original.id]?.excluded || typeof item.prescription !== 'string' || typeof item.duration !== 'string') throw new Error('Invalid draft')
      return { ...original, prescription: item.prescription, duration: item.duration }
    }) as WorkoutPlan['exercises']
    if (new Set(exercises.map(e => e.id)).size !== exercises.length) return null
    const ids = new Set(exercises.map(e => e.id))
    const checked: string[] = Array.isArray(raw.checked) ? [...new Set<string>(raw.checked.filter((id: unknown) => typeof id === 'string' && ids.has(id)))] : []
    const performance: PerformanceEntry[] = Array.isArray(raw.performance) ? raw.performance.filter((e: PerformanceEntry) => e && ids.has(e.exerciseId) && (e.unit === 'reps' || e.unit === 'seconds') && (e.weightUnit === 'lb' || e.weightUnit === 'kg')) : []
    return { plan: { ...plan, exercises }, checked, performance, rpe: Number.isInteger(raw.rpe) && raw.rpe >= 1 && raw.rpe <= 10 ? raw.rpe as number : 5, discomfort: raw.discomfort === true }
  } catch { return null }
}
export function removeDraft(key: string) {
  try { localStorage.removeItem(key) } catch { /* Storage may be unavailable. */ }
}
