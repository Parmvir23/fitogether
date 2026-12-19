import { exerciseLibrary, permitted, type TrainingPreferences } from './training'
import type { Exercise, WorkoutLog } from './domain'

export type MobilityType = 'morning' | 'evening'
export type MobilityLength = 'express' | 'standard' | 'extended'
export type Region = 'hips' | 'legs' | 'back' | 'shoulders' | 'wrists'
export interface MobilityStep { exercise: Exercise; seconds: number; warmup?: boolean }
export interface MobilitySession {
  type: MobilityType; minutes: number; regions: Region[]; steps: MobilityStep[]
}
export interface MobilityLog {
  id: string; type: MobilityType; day: string; minutes: number; regions: Region[]; exerciseIds: string[]; completedAt: string
}
export const regionOptions: Region[] = ['hips','legs','back','shoulders','wrists']
const morning: Record<Region, string[]> = {
  hips: ['hip-transitions','cat-cow','bodyweight-good-mornings'],
  legs: ['ankle-rocks','box-squat','single-leg-balance'],
  back: ['cat-cow','thoracic-rotations'],
  shoulders: ['shoulder-circles','thoracic-rotations'],
  wrists: ['wrist-circles'],
}
const evening: Record<Region, string[]> = {
  hips: ['kneeling-hip-flexor-stretch','figure-four-stretch'],
  legs: ['standing-calf-stretch','hamstring-stretch','side-lying-quad-stretch'],
  back: ['child-pose','ninety-ninety-hip-stretch'],
  shoulders: ['standing-chest-stretch','kneeling-lat-stretch'],
  wrists: ['wrist-flexor-stretch','wrist-extensor-stretch'],
}
export function localDay(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`
}
export function makeMobility(type: MobilityType, length: MobilityLength, regions: Region[], prefs: TrainingPreferences, logs: WorkoutLog[] = []): MobilitySession {
  const minutes = (type === 'morning' ? { express: 8, standard: 10, extended: 12 } : { express: 10, standard: 12, extended: 15 })[length]
  const selected = regions.length ? regions : regionOptions
  const pool = type === 'morning' ? morning : evening
  const ids = [...new Set(selected.flatMap(r => pool[r]))]
  // Keep each selected region represented before adding second choices.
  const ordered = [...new Set([...selected.map(r => pool[r][0]!), ...ids])]
  const exercises = ordered.flatMap(id => {
    const e = exerciseLibrary.find(x => x.id === id)
    return e && permitted(e, prefs, logs) ? [e] : []
  })
  if (!exercises.length) return { type, minutes, regions: selected, steps: [] }
  const warm = type === 'evening' ? exerciseLibrary.find(e => e.id === 'easy-walk' && permitted(e, prefs, logs)) : undefined
  // Evening begins with five minutes of easy walking; no equipment or jumping.
  if (type === 'evening' && !warm) return { type, minutes, regions: selected, steps: [] }
  const warmSeconds = type === 'evening' ? 300 : 0
  const budget = minutes * 60 - warmSeconds
  const count = Math.min(exercises.length, Math.max(1, Math.floor(budget / 40)))
  const chosen = exercises.slice(0, count)
  const steps: MobilityStep[] = chosen.map((exercise, i) => ({ exercise, seconds: Math.floor(budget / count) + (i < budget % count ? 1 : 0) }))
  if (warm) steps.unshift({ exercise: { ...warm, name: 'Easy walking warm-up', cue: 'Walk easily for five minutes, indoors or outdoors. Gradually increase pace if comfortable.' }, seconds: warmSeconds, warmup: true })
  return { type, minutes, regions: selected, steps }
}
