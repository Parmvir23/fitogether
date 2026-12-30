import { isWorkoutExecution, type WorkoutDraft } from './workoutPerformance'

export function draftKey(family: string | undefined, member: string, account?: string) {
  return `fitogether-workout-drafts-v2:${account ?? 'local'}:${family ?? 'local'}:${member}`
}
export function readDrafts(key: string): WorkoutDraft[] {
  try {
    const rows: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(rows) ? rows.filter((row): row is WorkoutDraft => typeof row?.id === 'string' &&
      Number.isInteger(row.position) && row.position >= 0 && isWorkoutExecution(row.execution)) : []
  } catch { return [] }
}
export function writeDraft(key: string, draft: WorkoutDraft) {
  localStorage.setItem(key, JSON.stringify([...readDrafts(key).filter(row => row.execution.plan.id !== draft.execution.plan.id),draft]))
}
export function removeDraft(key: string, workoutId: string) {
  localStorage.setItem(key, JSON.stringify(readDrafts(key).filter(row => row.execution.plan.id !== workoutId)))
}
