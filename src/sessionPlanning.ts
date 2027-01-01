import type { Exercise, WorkoutPlan } from './domain'
import { catalogById } from './catalog'
import { explicitlyLinked, permitted, type SessionType, type TrainingGoal, type TrainingPreferences } from './training'

const slots = {
  squat: ['goblet-squat', 'kettlebell-goblet-squat', 'bodyweight-squat', 'box-squat'],
  hinge: ['dumbbell-romanian-deadlift', 'kettlebell-romanian-deadlift', 'single-leg-bridge', 'glute-bridge'],
  lunge: ['dumbbell-reverse-lunge', 'step-ups', 'reverse-lunge', 'lateral-lunge'],
  press: ['dumbbell-floor-press', 'band-chest-press', 'push-up', 'incline-push-up', 'wall-push-up'],
  row: ['dumbbell-row', 'kettlebell-row', 'band-row'],
  overhead: ['dumbbell-shoulder-press', 'kettlebell-press', 'pike-push-up'],
  pulldown: ['band-lat-pulldown'],
  core: ['band-pallof-press', 'front-plank', 'dead-bug', 'bird-dog'],
  carry: ['suitcase-carry'],
  shoulder: ['prone-w-raise'],
  balance: ['step-down', 'reverse-lunge', 'bird-dog', 'bear-crawl'],
  mobility: ['ankle-rocks', 'thoracic-rotations', 'cat-cow', 'ninety-ninety-hip-stretch', 'kneeling-hip-flexor-stretch'],
  intervals: ['step-jack'],
} as const

type Slot = keyof typeof slots
const templates: Record<SessionType, { main: Slot[]; optional: Slot[]; focus: string }> = {
  full: { main: ['squat','hinge','press','row','core'], optional: ['lunge','overhead','pulldown','carry','shoulder'], focus: 'Legs, upper body and core' },
  upper: { main: ['press','row','overhead','pulldown','core'], optional: ['carry','shoulder'], focus: 'Chest, back, shoulders and core' },
  lower: { main: ['squat','hinge','lunge','core'], optional: ['carry','balance'], focus: 'Legs, hips and core' },
  push: { main: ['press','overhead','core'], optional: [], focus: 'Chest, shoulders and triceps' },
  pull: { main: ['row','pulldown','core'], optional: ['shoulder','carry'], focus: 'Back and core' },
  legs: { main: ['squat','hinge','lunge','core'], optional: ['balance','carry'], focus: 'Legs, hips and core' },
  mobility: { main: ['mobility'], optional: [], focus: 'Controlled movement through comfortable ranges' },
  balance: { main: ['balance'], optional: ['mobility'], focus: 'Single leg control and trunk stability' },
  conditioning: { main: ['intervals','mobility'], optional: [], focus: 'Low impact aerobic intervals' },
}
export const trainingDayNames = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']
export const sessionNames: Record<SessionType, string> = {
  full: 'Full-body strength', upper: 'Upper body', lower: 'Lower body', push: 'Push', pull: 'Pull',
  legs: 'Legs', mobility: 'Mobility', balance: 'Balance', conditioning: 'Conditioning',
}
const stress: Partial<Record<SessionType, string[]>> = {
  full: ['push','pull','legs'], upper: ['push','pull'], lower: ['legs'],
  push: ['push'], pull: ['pull'], legs: ['legs'],
}
export function sessionsOverlap(a?: SessionType, b?: SessionType) {
  return !a || !b || (stress[a] ?? []).some(group => stress[b]?.includes(group))
}

export function scheduleSessions(prefs: TrainingPreferences): { days: number[]; types?: SessionType[]; error?: string } {
  const days = [...prefs.trainingDays].sort((a,b) => (a + 6) % 7 - (b + 6) % 7)
  const count = days.length
  const movementGoalForSlot = [prefs.primaryGoal,...prefs.secondaryGoals].find(goal =>
    goal === 'mobility' || goal === 'balance' || goal === 'healthy-aging' || goal === 'cardio')
  const secondary = movementGoalForSlot === 'mobility' ? 'mobility' : movementGoalForSlot === 'balance' || movementGoalForSlot === 'healthy-aging' ? 'balance' : 'conditioning'
  const conflict = (types: SessionType[]) => days.findIndex((day, index) => {
    const next = (index + 1) % count
    return (days[next]! - day + 7) % 7 === 1 && sessionsOverlap(types[index], types[next])
  })
  const spaced = (types: SessionType[]) => conflict(types) === -1
  const full: SessionType[] = Array.from({ length: count }, () => 'full')
  const upperLower: SessionType[] = Array.from({ length: count }, (_, i) => i % 2 ? 'lower' : 'upper')
  const movementGoal = ['balance','mobility','healthy-aging','cardio'].includes(prefs.primaryGoal)
  const hybrid: SessionType[] = count === 1 ? [movementGoal ? secondary : 'full'] : count === 2 ? (movementGoal ? ['full',secondary] : ['upper','lower'])
    : count === 3 ? ['full',secondary,'full'] : count === 4 ? ['upper','lower',secondary,'full'] : ['upper','lower',secondary,'upper','lower']
  const split = prefs.split ?? 'auto'
  const missingDay = days.find(day => !prefs.customDays?.[day])
  if (split === 'custom' && missingDay !== undefined) return { days, error:`Choose a session type for ${trainingDayNames[missingDay]}.` }
  if (split === 'upperLower' && count < 2) return { days, error:'Upper / lower needs at least two days. Pick another day or choose Full body.' }
  if (split === 'ppl' && count < 3) return { days, error:'Push / pull / legs needs at least three days. Pick more days or choose Recommended.' }
  const requested: SessionType[] = split === 'custom' ? days.map(day => prefs.customDays![day]!)
    : split === 'full' ? full : split === 'upperLower' ? upperLower : split === 'ppl' ? ['push','pull','legs','push','pull'].slice(0,count) as SessionType[]
    : split === 'hybrid' ? hybrid : movementGoal ? hybrid
    : spaced(full) ? full : upperLower
  const arrangements = split === 'custom' ? [requested] : requested.map((_, i) => [...requested.slice(i), ...requested.slice(0,i)])
  const types = arrangements.find(spaced)
  if (!types) {
    const first = conflict(requested)
    const next = (first + 1) % count
    const from = trainingDayNames[days[first]!]!
    const to = trainingDayNames[days[next]!]!
    const choice = split === 'full'
      ? 'Choose Recommended or Upper / lower to keep your days, or pick nonconsecutive days for Full body.'
      : split === 'custom'
        ? 'Change one of those sessions to a different muscle group or mobility, or pick days with a break between them.'
        : 'Choose Recommended to use a compatible split, or change the selected days.'
    return { days, error:`${from} (${sessionNames[requested[first]!]}) and ${to} (${sessionNames[requested[next]!]}) train the same muscles back to back. ${choice}` }
  }
  return { days, types }
}

const targets: Record<TrainingGoal, { reps: [number,number]; rest: number; reserve: number; weekly: number }> = {
  strength: { reps:[5,8], rest:120, reserve:2, weekly:6 },
  muscle: { reps:[8,15], rest:90, reserve:2, weekly:10 },
  general: { reps:[8,12], rest:75, reserve:3, weekly:6 },
  'healthy-aging': { reps:[8,12], rest:90, reserve:3, weekly:4 },
  mobility: { reps:[6,10], rest:60, reserve:4, weekly:4 },
  balance: { reps:[6,10], rest:75, reserve:4, weekly:4 },
  cardio: { reps:[10,15], rest:75, reserve:3, weekly:4 },
}
export function prescribe(exercise: Exercise, prefs: TrainingPreferences, sets: number): Exercise {
  const target = targets[prefs.primaryGoal]
  const item = catalogById.get(exercise.id)!
  const dose = item.local!.dose
  const resistance = exercise.kind === 'strength' && dose !== 'hold' && dose !== 'hold-side'
  const reserve = prefs.level === 'starting' ? Math.max(4, target.reserve) : target.reserve
  const [min,max] = prefs.level === 'starting' && prefs.primaryGoal === 'strength' ? [8,12] : target.reps
  const perSide = ['side','hold-side','stretch'].includes(dose)
  const timed = exercise.id === 'suitcase-carry' || dose === 'hold' || dose === 'hold-side' || dose === 'stretch'
  const interval = dose === 'interval'
  const amount = timed ? 20 : max
  const rest = resistance || exercise.kind === 'strength' ? target.rest : 30
  return { ...exercise,
    prescription: interval ? '4 rounds · 20 sec brisk / 40 sec easy' :
      `${sets} × ${timed ? '20 sec' : `${min}–${max} reps`}${perSide ? ' each side' : ''}`,
    duration: interval ? 'Conversational pace' : `Rest ${rest} sec between sets`,
    trackingUnit: timed || interval ? 'seconds' : exercise.trackingUnit,
    workSets: interval ? 0 : sets,
    plannedSeconds: interval ? 240 + 30 : sets * amount * (timed ? 1 : 3) * (perSide ? 2 : 1) + (sets - 1) * rest + 30,
    loadGuide: resistance ? `Choose a load, band tension or bodyweight variation that leaves about ${reserve} clean reps in reserve.` : undefined,
  }
}

const prepSeconds = 5 * 60
const cooldownSeconds = 3 * 60
export function planMinutes(exercises: Exercise[]) {
  return Math.ceil((prepSeconds + cooldownSeconds + exercises.reduce((total, exercise) => total + (exercise.plannedSeconds ?? 0), 0)) / 60)
}

function primaryMuscles(exercise: Exercise) {
  return exercise.kind === 'strength' ? catalogById.get(exercise.id)?.local?.details?.primaryMuscles ?? [] : []
}

export function weeklySetTotals(sessions: WorkoutPlan[]) {
  const totals: Record<string,number> = {}
  for (const session of sessions) for (const exercise of session.exercises) {
    for (const group of primaryMuscles(exercise)) totals[group] = (totals[group] ?? 0) + (exercise.workSets ?? 0)
  }
  return totals
}

export function constructSession(type: SessionType, day: number, prefs: TrainingPreferences, logs: Parameters<typeof permitted>[2], volume: Record<string, number>, occurrence = 0) {
  const template = templates[type]
  const strength = !!stress[type]
  const pool = (slot: Slot) => slots[slot].flatMap(id => {
    const entry = catalogById.get(id)
    if (!entry?.local) return []
    const preferredId = prefs.exerciseRules[id]?.replacementId
    const preferred = preferredId ? catalogById.get(preferredId)?.local : undefined
    const selected = preferred && explicitlyLinked(entry.local,preferred) && permitted(preferred,prefs,logs) ? preferred : entry.local
    if (!permitted(selected,prefs,logs)) return []
    if (prefs.level === 'starting' && ['push-up','pike-push-up','bear-crawl','front-plank'].includes(selected.id)) return []
    return [selected]
  }).sort((a,b) => {
    const score = (x: Exercise) => Number(!!x.details && prefs.preferredPatterns.includes(x.details.pattern)) * 2 +
      Number(!!prefs.exerciseRules[x.id]?.favorite)
    const moreSupport = (e: Exercise) => ['box-squat','wall-push-up','glute-bridge','bird-dog','step-down'].includes(e.id)
    return score(b) - score(a) || (prefs.level === 'starting' ? Number(moreSupport(b)) - Number(moreSupport(a)) : 0)
  })
  const mainSlots = template.main.map(slot => {
    if (type !== 'full' || occurrence % 2 === 0) return slot
    const alternative = slot === 'squat' ? 'lunge' : slot === 'press' ? 'overhead' : slot === 'row' ? 'pulldown' : slot
    return pool(alternative).length ? alternative : slot
  })
  // A reviewed shoulder movement supports upper days without a pulling setup.
  // It is still counted as shoulder work, and the program retains its pulling coverage warning.
  if (type === 'upper' && !pool('row').length && !pool('pulldown').length) mainSlots.push('shoulder')
  const essential = [...new Map(mainSlots.flatMap(slot => (strength ? pool(slot).slice(0,1) : pool(slot).slice(0,3))).map(e => [e.id,e])).values()]
  const major = essential.filter(e => e.details?.pattern && !['anti-extension','anti-lateral','anti-rotation','spinal-stability','trunk-flexion'].includes(e.details.pattern))
  const minimum = type === 'push' || type === 'pull' ? 2 : 3
  if (type === 'pull' && !pool('row').length && !pool('pulldown').length) {
    return { error:'A Pull session needs a row or pulldown. Add compatible equipment, check your exercise exclusions, or choose a different split.' }
  }
  if (essential.length < minimum) {
    return { error:`${sessionNames[type]} needs at least ${minimum} compatible exercises. Check your equipment and exclusions, or choose a different split.` }
  }
  if (strength && major.length === 0) {
    return { error:`${sessionNames[type]} needs a main strength movement. Check your equipment and exclusions, or choose a different split.` }
  }
  let exercises = essential.map(e => prescribe(e,prefs,1))
  if (planMinutes(exercises) > prefs.minutes) return { error:`${sessionNames[type]} needs at least ${planMinutes(exercises)} minutes for the main exercises, warm-up and cooldown.` }
  const maxSets = prefs.level === 'starting' ? 2 : prefs.level === 'experienced' ? (prefs.primaryGoal === 'muscle' ? 4 : 3) : (prefs.primaryGoal === 'muscle' ? 3 : 2)
  const totalFor = (group: string) => exercises.reduce((n,e) => n + (primaryMuscles(e).includes(group) ? e.workSets ?? 0 : 0), volume[group] ?? 0)
  if (strength) {
    for (let sets = 2; sets <= maxSets; sets++) {
      for (const [index, exercise] of exercises.entries()) {
        if (exercise.workSets !== sets - 1 || primaryMuscles(exercise).some(group => totalFor(group) >= targets[prefs.primaryGoal].weekly)) continue
        const next = prescribe(exercise,prefs,sets)
        const candidate = exercises.map((item,i) => i === index ? next : item)
        if (planMinutes(candidate) <= prefs.minutes) exercises = candidate
      }
    }
  }
  const extras = template.optional.flatMap(slot => pool(slot).slice(0,1)).filter(e => !exercises.some(x => x.id === e.id))
  if (extras.length) extras.push(...extras.splice(0, occurrence % extras.length))
  const optional: Exercise[] = []
  for (const extra of extras) {
    if (optional.length >= 2 || optional.some(e => e.id === extra.id)) continue
    const dose = prescribe(extra,prefs,1)
    if (planMinutes([...exercises,...optional,dose]) <= prefs.minutes) optional.push(dose)
  }
  for (const exercise of exercises) for (const group of primaryMuscles(exercise)) volume[group] = (volume[group] ?? 0) + (exercise.workSets ?? 0)
  const duration = planMinutes(exercises)
  const plan: WorkoutPlan = {
    id: '', title: sessionNames[type], sessionType:type, day,
    kind: strength ? 'strength' : type === 'conditioning' ? 'cardio' : type === 'balance' ? 'balance' : 'mobility',
    focus: template.focus, duration, estimatedMinutes:duration, exercises, optionalExercises:optional,
    warmup:'Spend 5 minutes moving easily and practising the first movement with light resistance.',
    cooldown:'Finish with 3 minutes of easy movement and relaxed breathing.',
    restPeriod:'Follow the rest time shown for each exercise. Take longer if you need it.',
    guidance:'Warm up for 5 minutes. Use the listed rest and effort targets, then cool down for 3 minutes.',
  }
  return { plan }
}
