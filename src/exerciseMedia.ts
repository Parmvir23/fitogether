import type { Exercise } from './domain'

export interface ExerciseDemoMedia {
  start: string
  end: string
  sourceName: string
}

const media: Record<string, ExerciseDemoMedia> = {
  'sit-to-stand': { start: '/exercises/movement-sequences/box-squat/start.webp', end: '/exercises/movement-sequences/box-squat/end.webp', sourceName: 'Box Squat' },
  bridge: { start: '/exercises/movement-sequences/glute-bridge/start.webp', end: '/exercises/movement-sequences/glute-bridge/end.webp', sourceName: 'Glute Bridge' },
  'hip-mobility': { start: '/exercises/movement-sequences/ninety-ninety-hip-stretch/hold.webp', end: '/exercises/movement-sequences/ninety-ninety-hip-stretch/hold.webp', sourceName: '90/90 Hip Stretch' },
  'calf-raise': { start: '/exercises/movement-sequences/calf-raises/start.webp', end: '/exercises/movement-sequences/calf-raises/end.webp', sourceName: 'Calf Raises' },
  march: { start: '/exercises/movement-sequences/marching-in-place/start.webp', end: '/exercises/movement-sequences/marching-in-place/end.webp', sourceName: 'March in Place' },
  squat: { start: '/exercises/movement-sequences/bodyweight-squat/start.webp', end: '/exercises/movement-sequences/bodyweight-squat/end.webp', sourceName: 'Bodyweight Squat' },
  'push-up': { start: '/exercises/movement-sequences/incline-push-up/start.webp', end: '/exercises/movement-sequences/incline-push-up/end.webp', sourceName: 'Incline Push-Up' },
  'bridge-active': { start: '/exercises/movement-sequences/glute-bridge/start.webp', end: '/exercises/movement-sequences/glute-bridge/end.webp', sourceName: 'Glute Bridge' },
  'dead-bug': { start: '/exercises/movement-sequences/dead-bug/start.webp', end: '/exercises/movement-sequences/dead-bug/end.webp', sourceName: 'Dead Bug' },
  ankle: { start: '/exercises/movement-sequences/ankle-rocks/start.webp', end: '/exercises/movement-sequences/ankle-rocks/end.webp', sourceName: 'Ankle Rocks' },
  'warmup-march': { start: '/exercises/movement-sequences/marching-in-place/start.webp', end: '/exercises/movement-sequences/marching-in-place/end.webp', sourceName: 'March in Place' },
  'heel-toe': { start: '/exercises/walk.svg', end: '/exercises/walk.svg', sourceName: 'Walking' },
  'hip-hinge': { start: '/exercises/movement-sequences/bodyweight-good-mornings/start.webp', end: '/exercises/movement-sequences/bodyweight-good-mornings/end.webp', sourceName: 'Bodyweight Good Mornings' },
  walk: { start: '/exercises/walk.svg', end: '/exercises/walk.svg', sourceName: 'Walking' },
}

export function exerciseDemo(exercise: Exercise): ExerciseDemoMedia {
  return media[exercise.id] ?? {
    start: `/exercises/${exercise.illustration}.svg`,
    end: `/exercises/${exercise.illustration}.svg`,
    sourceName: exercise.name,
  }
}
