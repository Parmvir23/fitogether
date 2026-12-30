import type { Exercise } from './domain'

export type MovementPattern = 'horizontal-push' | 'vertical-push' | 'horizontal-pull' | 'vertical-pull' |
  'squat' | 'hinge' | 'lunge' | 'anti-extension' | 'anti-rotation' | 'anti-lateral' | 'spinal-stability' |
  'trunk-flexion' | 'hip-mobility' | 'spine-mobility' | 'ankle' | 'shoulder' | 'wrist' |
  'elbow-flexion' | 'balance' | 'coordination' | 'functional' | 'flexibility' | 'conditioning' | 'power'
export type Difficulty = 'beginner' | 'intermediate' | 'advanced' | 'expert'
export interface ExerciseDetails {
  pattern: MovementPattern
  description: string
  difficulty: Difficulty | null
  aliases: string[]
  bodyRegion?: string
  primaryMuscles: string[]
  secondaryMuscles: string[]
  objectives: string[]
  unilateral: boolean
  steps: string[]
  mistakes: string[]
  breathing: string
  jointConsiderations: string
  prerequisites: string[]
  regressions: string[]
  progressions: string[]
  evidence: string[]
  rest: string
  safety: string
}

const groups: Partial<Record<MovementPattern, string[]>> = {
  'horizontal-push': ['wall-push-up','incline-push-up','push-up','dumbbell-floor-press','band-chest-press'],
  'vertical-push': ['dumbbell-shoulder-press','kettlebell-press','pike-push-up'],
  'horizontal-pull': ['band-row','dumbbell-row','kettlebell-row'],
  'vertical-pull': ['band-lat-pulldown'],
  squat: ['bodyweight-squat','box-squat','goblet-squat','kettlebell-goblet-squat','wall-sit'],
  hinge: ['dumbbell-romanian-deadlift','kettlebell-romanian-deadlift','bodyweight-good-mornings','glute-bridge','glute-bridge-march','single-leg-rdl','single-leg-bridge'],
  lunge: ['reverse-lunge','dumbbell-reverse-lunge','lateral-lunge','step-ups','bulgarian-split-squat','split-squat','step-down'],
  'anti-extension': ['dead-bug','front-plank','hand-plank'],
  'anti-rotation': ['band-pallof-press','shoulder-taps'],
  'anti-lateral': ['side-plank','knee-side-plank','suitcase-carry'],
  'spinal-stability': ['bird-dog'],
  'trunk-flexion': ['reverse-crunch'],
  'hip-mobility': ['hip-transitions'],
  'spine-mobility': ['thoracic-rotations','cat-cow','open-book'],
  ankle: ['supported-calf-raise','calf-raises','wall-tibialis-raise','ankle-rocks'],
  shoulder: ['scap-push-ups','band-external-rotation','prone-w-raise','shoulder-circles'],
  wrist: ['dumbbell-wrist-curl','dumbbell-reverse-wrist-curl','wrist-circles'],
  balance: ['single-leg-balance','balance-reach','tandem-stance'], coordination: ['lateral-step'], power: ['fast-chair-stand'],
  'elbow-flexion': ['band-curl','dumbbell-curl','dumbbell-hammer-curl'],
  functional: ['bear-crawl'],
  flexibility: ['kneeling-hip-flexor-stretch','standing-chest-stretch','side-lying-quad-stretch','standing-calf-stretch','kneeling-lat-stretch','child-pose','ninety-ninety-hip-stretch','hamstring-stretch','figure-four-stretch','wrist-extensor-stretch','wrist-flexor-stretch'],
  conditioning: ['step-jack','easy-walk','mountain-climbers'],
}
const levels: Partial<Record<Difficulty, string[]>> = {
  intermediate: ['hand-plank','band-squat','incline-push-up','push-up','reverse-lunge','lateral-lunge','step-ups','front-plank','side-plank','bird-dog','bear-crawl','single-leg-rdl','reverse-crunch','scap-push-ups','dumbbell-romanian-deadlift','kettlebell-romanian-deadlift','mountain-climbers','split-squat','step-down','single-leg-bridge','pike-push-up','shoulder-taps'],
  advanced: ['fast-chair-stand','pike-push-up','bulgarian-split-squat','glute-bridge-march'],
}
const links: Record<string, { easier?: string[]; harder?: string[]; requires?: string[] }> = {
  'fast-chair-stand': { easier:['box-squat'], requires:['box-squat'] },
  'split-squat': { easier:['box-squat'], harder:['bulgarian-split-squat'] },
  'step-down': { easier:['step-ups'] },
  'single-leg-bridge': { easier:['glute-bridge'], requires:['glute-bridge'] },
  'pike-push-up': { easier:['wall-push-up'], requires:['push-up'] },
  'shoulder-taps': { easier:['dead-bug'], requires:['front-plank'] },
  'balance-reach': { easier:['single-leg-balance'], requires:['single-leg-balance'] },
  'wall-push-up': { harder:['incline-push-up'] },
  'incline-push-up': { easier:['wall-push-up'], harder:['push-up'] },
  'push-up': { easier:['incline-push-up'], requires:['incline-push-up'] },
  'box-squat': { harder:['bodyweight-squat'] },
  'bodyweight-squat': { easier:['box-squat'], harder:['goblet-squat'] },
  'goblet-squat': { easier:['bodyweight-squat'] },
  'reverse-lunge': { easier:['box-squat'], harder:['bulgarian-split-squat'] },
  'bulgarian-split-squat': { easier:['reverse-lunge'], requires:['reverse-lunge'] },
  'single-leg-rdl': { easier:['dumbbell-romanian-deadlift'], requires:['dumbbell-romanian-deadlift','single-leg-balance'] },
  'dead-bug': { harder:['front-plank'] },
  'front-plank': { easier:['dead-bug'] },
  'knee-side-plank': { harder:['side-plank'] },
  'side-plank': { easier:['knee-side-plank'], requires:['knee-side-plank'] },
  'single-leg-balance': { harder:['single-leg-rdl'] },
}
const aliases: Record<string, string[]> = {
  'box-squat':['sit to stand','chair squat'], 'bodyweight-good-mornings':['hip hinge','good morning'],
  'wall-tibialis-raise':['toe raise','shin raise'], 'band-pallof-press':['anti rotation press'],
  'front-plank':['forearm plank'], 'cat-cow':['cat cow','spinal waves'], 'single-leg-rdl':['single leg deadlift'],
}
const muscleByPattern: Record<MovementPattern, string[]> = {
  'horizontal-push':['chest','triceps','shoulders'], 'vertical-push':['shoulders','triceps'],
  'horizontal-pull':['upper back','lats','biceps'], 'vertical-pull':['lats','biceps','upper back'],
  squat:['quadriceps','glutes'], hinge:['hamstrings','glutes'], lunge:['quadriceps','glutes'],
  'anti-extension':['abdominals'], 'anti-rotation':['abdominals','obliques'], 'anti-lateral':['obliques','abdominals'],
  'spinal-stability':['abdominals','spinal extensors'], 'trunk-flexion':['abdominals'],
  'hip-mobility':['hip muscles'], 'spine-mobility':['upper back'], ankle:['calves','shin muscles'],
  shoulder:['shoulder muscles','upper back'], wrist:['forearms'], balance:['hips','ankles'],
  'elbow-flexion':['biceps','forearms'],
  coordination:['hips','shoulders'], functional:['shoulders','hips','abdominals'],
  flexibility:['target muscle group'], conditioning:['heart and lungs','legs'], power:['legs','hips'],
}
const specificMuscles: Record<string, [string[], string[]]> = {
  'seated-ankle-circles': [['tibialis'],['calves']],
  'seated-shoulder-rolls-scapular-retraction': [['traps'],['upper back']],
  'dumbbell-lateral-raise': [['side delts'],['front delts','traps']],
  'hand-plank': [['abdominals'],['shoulders','triceps','glutes','quadriceps']],
  'band-curl': [['biceps'],['forearms']],
  'dumbbell-curl': [['biceps'],['forearms']],
  'dumbbell-hammer-curl': [['biceps'],['forearms']],
  'glute-bridge': [['glutes'], ['hamstrings','spinal extensors']],
  'glute-bridge-march': [['glutes','abdominals'], ['hamstrings']],
  'single-leg-bridge': [['glutes','hamstrings'], ['abdominals']],
  'supported-calf-raise': [['calves'], ['foot muscles']],
  'calf-raises': [['calves'], ['foot muscles']],
  'wall-tibialis-raise': [['shin muscles'], ['foot muscles']],
  'kneeling-hip-flexor-stretch': [['hip flexors'], ['quadriceps']],
  'standing-calf-stretch': [['calves'], []],
  'side-lying-quad-stretch': [['quadriceps'], []],
  'hamstring-stretch': [['hamstrings'], []],
  'figure-four-stretch': [['glutes'], ['hip rotators']],
  'ninety-ninety-hip-stretch': [['hip rotators'], ['glutes']],
  'standing-chest-stretch': [['chest'], ['front shoulders']],
  'kneeling-lat-stretch': [['lats'], ['shoulders']],
  'child-pose': [['spinal extensors','lats'], ['hips']],
  'wrist-flexor-stretch': [['wrist flexors'], ['forearms']],
  'wrist-extensor-stretch': [['wrist extensors'], ['forearms']],
  'single-leg-balance': [['hip stabilizers','foot muscles'], ['calves']],
  'balance-reach': [['hip stabilizers','foot muscles'], ['calves']],
}
const unilateral = new Set(['reverse-lunge','dumbbell-reverse-lunge','lateral-lunge','step-ups','bulgarian-split-squat','split-squat','step-down',
  'single-leg-rdl','single-leg-bridge','glute-bridge-march','bird-dog','dead-bug','band-pallof-press','side-plank','knee-side-plank',
  'dumbbell-row','kettlebell-row','kettlebell-press','shoulder-taps','bear-crawl','side-lying-leg-raise','single-leg-balance','balance-reach',
  'ankle-rocks','thoracic-rotations','open-book','hip-transitions','shoulder-circles','wrist-circles','single-leg-rdl'])
const jointNotes: Partial<Record<MovementPattern, string>> = {
  squat:'Keep feet grounded and use a comfortable knee and hip depth.',
  hinge:'Move through the hips; avoid forcing the lower back or hamstrings.',
  lunge:'Use a stable support and a comfortable knee and hip range.',
  'horizontal-push':'Keep wrists and shoulders comfortable; use a wall or handles if needed.',
  'vertical-push':'Avoid forcing overhead range or arching the lower back.',
  'horizontal-pull':'Keep shoulders comfortable and avoid jerking the resistance.',
  'vertical-pull':'Use secure equipment and avoid swinging or pulling behind the neck.',
  ankle:'Keep the ankle and knee movement comfortable and use stable support.',
  flexibility:'Aim for mild tension only; do not bounce or force the joint.',
  wrist:'Use a small comfortable wrist range and light resistance.',
  balance:'Stay within reach of a stable support.',
}
const mistakes: Partial<Record<MovementPattern, string[]>> = {
  squat:['Letting the feet lift or using a depth you cannot control.'],
  hinge:['Rounding the back or turning the hinge into a squat.'],
  'horizontal-push':['Sagging through the trunk or flaring elbows excessively.'],
  'vertical-push':['Arching the lower back to reach overhead.'],
  'horizontal-pull':['Rocking the torso or shrugging the shoulders.'],
  'vertical-pull':['Swinging or pulling behind the neck.'],
  lunge:['Using an unstable surface or losing balance.'],
  'anti-extension':['Holding the breath or allowing the lower back to arch.'],
  flexibility:['Bouncing or forcing a painful range.'],
  balance:['Moving away from support before feeling steady.'],
}
export function exerciseDetails(exercise: Pick<Exercise,'id'|'name'|'cue'|'kind'|'trackingUnit'>, legacyPattern = '', sourceDifficulty: Difficulty | null = null): ExerciseDetails {
  const fallback: Record<string, MovementPattern> = {
    push:'horizontal-push', pull:'horizontal-pull', shoulder:'shoulder', squat:'squat', hinge:'hinge',
    'single-leg':'lunge', core:'spinal-stability', ankle:'ankle', wrist:'wrist', spine:'spine-mobility',
    hip:'hip-mobility', conditioning:'conditioning',
  }
  const pattern = (Object.entries(groups).find(([, ids]) => ids?.includes(exercise.id))?.[0] as MovementPattern | undefined)
    ?? fallback[legacyPattern] ?? (exercise.kind === 'cardio' ? 'conditioning' : 'functional')
  const difficulty = sourceDifficulty ?? (Object.entries(levels).find(([, ids]) => ids?.includes(exercise.id))?.[0] as Difficulty | undefined) ?? null
  const link = links[exercise.id]
  const regressions = [...new Set([...(link?.easier ?? []), ...Object.entries(links).filter(([, v]) => v.harder?.includes(exercise.id)).map(([id]) => id)])]
  const progressions = [...new Set([...(link?.harder ?? []), ...Object.entries(links).filter(([, v]) => v.easier?.includes(exercise.id)).map(([id]) => id)])]
  return {
    pattern, description: exercise.cue, difficulty, aliases: aliases[exercise.id] ?? [],
    primaryMuscles: specificMuscles[exercise.id]?.[0] ?? muscleByPattern[pattern],
    secondaryMuscles: specificMuscles[exercise.id]?.[1] ?? muscleByPattern[pattern].slice(1),
    objectives: [exercise.kind, ...(pattern.startsWith('anti-') || pattern === 'spinal-stability' || pattern === 'trunk-flexion' ? ['core stability'] : []),
      ...(pattern === 'power' ? ['power'] : []),
      ...(pattern === 'flexibility' ? ['flexibility'] : [])],
    unilateral: unilateral.has(exercise.id) || (exercise.kind === 'mobility' && /switch sides|switch hands|each side/.test(exercise.cue.toLowerCase())),
    steps: exercise.cue.split(/(?<=\.)\s+/).filter(Boolean),
    mistakes: mistakes[pattern] ?? ['Rushing the movement or working beyond a comfortable range.'],
    breathing: exercise.kind === 'strength' ? 'Exhale during the effort; inhale on the return. Keep breathing during holds.' : 'Breathe normally and avoid holding your breath.',
    jointConsiderations: jointNotes[pattern] ?? 'Use a comfortable range and stable support where needed.',
    prerequisites: link?.requires ?? [], regressions, progressions,
    evidence: exercise.kind === 'mobility' && pattern === 'flexibility' ? ['https://pubmed.ncbi.nlm.nih.gov/39614059/']
      : exercise.kind === 'balance' ? ['https://www.cochrane.org/evidence/CD012424_exercise-preventing-falls-older-people-living-community']
      : exercise.kind === 'cardio' ? ['https://www.cdc.gov/physical-activity-basics/guidelines/adults.html']
      : exercise.kind === 'strength' ? ['https://pmc.ncbi.nlm.nih.gov/articles/PMC12965823/'] : [],
    rest: exercise.kind === 'strength' ? '60–90 seconds between sets, or longer as needed.' : 'Rest as needed between repetitions or holds.',
    safety: 'Use stable support when needed. Stop for sharp pain, dizziness, swelling or instability.',
  }
}
