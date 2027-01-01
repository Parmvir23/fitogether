import { completedSets } from './workoutPerformance'
import type { ExerciseKind, WorkoutLog } from './domain'

type QuestKind = 'strength' | 'cardio' | 'mobility' | 'recovery' | 'other'
export function questKind(id: string, kind?: ExerciseKind): QuestKind {
  if (kind) return kind === 'balance' ? 'mobility' : kind
  if (id.startsWith('training-')) {
    const day = Number(id.split('-').slice(-1)[0])
    if ([1, 3, 5].includes(day)) return 'strength'
    if ([2, 6].includes(day)) return 'cardio'
    if (day === 4) return 'mobility'
    if (day === 0) return 'recovery'
  }
  if (/strength|full-body/.test(id)) return 'strength'
  if (/recover|rest/.test(id)) return 'recovery'
  if (/mobility/.test(id)) return 'mobility'
  if (/athletic|cardio|walk|coordination/.test(id)) return 'cardio'
  return 'other'
}
const xpByKind: Record<QuestKind, number> = { strength: 50, cardio: 45, mobility: 35, recovery: 25, other: 40 }
function dayKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
export function questXp(id: string, kind?: ExerciseKind) { return xpByKind[questKind(id,kind)] }
export function availableQuestXp(id: string, logs: WorkoutLog[], now = new Date(), kind?: ExerciseKind) {
  const today = dayKey(now)
  const earned = logs.reduce((best, log) => {
    const date = new Date(log.completedAt)
    return Number.isFinite(date.getTime()) && date <= now && dayKey(date) === today
      ? Math.max(best, questXp(log.workoutId,log.workoutKind)) : best
  }, 0)
  return Math.max(0, questXp(id,kind) - earned)
}
export type BadgeRarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'milestone'

type BadgeMetric = 'days' | 'strength' | 'cardio' | 'mobility' | 'recovery' | 'streak' | 'logged' | 'moves' | 'level'
type TierThreshold = readonly [minimum: number, tier: BadgeRarity]

// Descending thresholds compare milestones measured by the same criterion.
// Movement breadth has no fixed time or effort requirement, so it uses a neutral tier.
const sessionTiers: readonly TierThreshold[] = [[7, 'rare'], [3, 'uncommon'], [1, 'common']]
const badgeTiers: Record<BadgeMetric, readonly TierThreshold[]> = {
  days: [[100, 'legendary'], [50, 'epic'], [25, 'rare'], [10, 'uncommon'], [1, 'common']],
  strength: [[10, 'epic'], [5, 'rare'], [3, 'uncommon'], [1, 'common']],
  cardio: sessionTiers,
  mobility: sessionTiers,
  recovery: sessionTiers,
  streak: [[14, 'epic'], [7, 'rare'], [3, 'uncommon']],
  logged: [[10, 'rare'], [3, 'uncommon']],
  moves: [],
  level: [[5, 'rare']], // Level 5 takes 550 XP, at most 50 of which can be earned per day.
}

export interface Achievement {
  id: string
  name: string
  description: string
  current: number
  goal: number
  rarity: BadgeRarity
}
export function gameProgress(logs: WorkoutLog[], now = new Date()) {
  const valid = logs.filter(l => {
    const time = new Date(l.completedAt).getTime()
    return Number.isFinite(time) && time <= now.getTime()
  })
  const days = new Map<string, number>()
  for (const log of valid) {
    const key = dayKey(new Date(log.completedAt))
    days.set(key, Math.max(days.get(key) ?? 0, questXp(log.workoutId,log.workoutKind)))
  }
  const xp = [...days.values()].reduce((a, b) => a + b, 0)
  let level = 1
  let levelStart = 0
  let nextLevel = 100
  while (xp >= nextLevel) {
    level++
    levelStart = nextLevel
    nextLevel += 100 + (level - 1) * 25
  }
  const ranks = ['Initiate', 'Pathfinder', 'Ascendant', 'Luminary', 'Zenith']
  const rank = ranks[Math.min(ranks.length - 1, Math.floor((level - 1) / 3))]!
  let bestStreak = 0
  let run = 0
  let previous: Date | undefined
  for (const key of [...days.keys()].sort()) {
    const date = new Date(`${key}T12:00:00`)
    const expected = previous ? new Date(previous) : undefined
    if (expected) expected.setDate(expected.getDate() + 1)
    run = expected && dayKey(expected) === key ? run + 1 : 1
    bestStreak = Math.max(bestStreak, run)
    previous = date
  }
  const cursor = new Date(now)
  if (!days.has(dayKey(cursor))) cursor.setDate(cursor.getDate() - 1)
  let streak = 0
  while (days.has(dayKey(cursor))) { streak++; cursor.setDate(cursor.getDate() - 1) }
  const countKind = (kind: QuestKind) => new Set(valid.filter(l => questKind(l.workoutId,l.workoutKind) === kind).map(l => dayKey(new Date(l.completedAt)))).size
  const strength = countKind('strength')
  const cardio = countKind('cardio')
  const mobility = countKind('mobility')
  const recovery = countKind('recovery')
  const logged = valid.filter(l => l.execution?.movements.some(movement => completedSets(movement).length) || l.performance?.some(p => p.sets !== undefined || p.amount !== undefined || p.weight !== undefined)).length
  const distinctMoves = new Set(valid.flatMap(l => l.exerciseIds ?? [])).size
  const metrics = { days: days.size, strength, cardio, mobility, recovery, streak: bestStreak, logged, moves: distinctMoves, level }
  const milestones: Array<[string, string, string, BadgeMetric, number]> = [
    ['first', 'First Quest', 'Complete your first training day.', 'days', 1],
    ['strength-first', 'Iron Spark', 'Complete a strength day.', 'strength', 1],
    ['cardio-first', 'Pulse', 'Complete a conditioning day.', 'cardio', 1],
    ['mobility-first', 'Open Range', 'Complete a mobility day.', 'mobility', 1],
    ['recovery', 'Restful Moon', 'Complete a recovery day.', 'recovery', 1],
    ['strength-three', 'Stone Hands', 'Complete 3 strength days.', 'strength', 3],
    ['strength', 'Steel Core', 'Complete 5 strength days.', 'strength', 5],
    ['strength-ten', 'Mountain Forge', 'Complete 10 strength days.', 'strength', 10],
    ['cardio', 'Heart in Motion', 'Complete 3 conditioning days.', 'cardio', 3],
    ['cardio-seven', 'Wind Runner', 'Complete 7 conditioning days.', 'cardio', 7],
    ['mobility', 'Range Explorer', 'Complete 3 mobility days.', 'mobility', 3],
    ['mobility-seven', 'Lotus Flow', 'Complete 7 mobility days.', 'mobility', 7],
    ['recovery-three', 'Quiet Tide', 'Complete 3 recovery days.', 'recovery', 3],
    ['recovery-seven', 'Moon Keeper', 'Complete 7 recovery days.', 'recovery', 7],
    ['rhythm', 'Steady Rhythm', 'Show up on 3 consecutive days, including recovery.', 'streak', 3],
    ['week', 'Seven Day Rhythm', 'Show up on 7 consecutive days, including recovery.', 'streak', 7],
    ['streak-fourteen', 'Constellation', 'Show up on 14 consecutive days, including recovery.', 'streak', 14],
    ['days-ten', 'Trail Marker', 'Complete 10 distinct training days.', 'days', 10],
    ['days-twenty-five', 'Wayfinder', 'Complete 25 distinct training days.', 'days', 25],
    ['days-fifty', 'Horizon', 'Complete 50 distinct training days.', 'days', 50],
    ['days-hundred', 'Centurion', 'Complete 100 distinct training days.', 'days', 100],
    ['journal', 'Training Journal', 'Record sets, reps, time or load in 3 sessions.', 'logged', 3],
    ['journal-ten', 'Field Scholar', 'Record performance in 10 sessions.', 'logged', 10],
    ['moves-twelve', 'Movement Atlas', 'Complete 12 different movements.', 'moves', 12],
    ['level-five', 'Ascendant', 'Reach player level 5.', 'level', 5],
  ]
  const achievements: Achievement[] = milestones.map(([id, name, description, metric, goal]) =>
    ({ id, name, description, current: metrics[metric], goal, rarity: badgeTiers[metric].find(([minimum]) => goal >= minimum)?.[1] ?? 'milestone' }))
  return { xp, level, rank, levelStart, nextLevel, levelXp: xp - levelStart, needed: nextLevel - levelStart, streak, bestStreak, achievements }
}
