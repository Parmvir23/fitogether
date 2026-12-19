import { exerciseDetails, type MovementPattern } from './exerciseDetails'
import { normalizeAvatarId, type AvatarId } from './avatars'
import type { Exercise, ExerciseKind, MemberId, WorkoutLog, WorkoutPlan } from './domain'

export const equipmentOptions = [
  { id: 'band', label: 'Resistance band' },
  { id: 'dumbbells', label: 'Dumbbells (including Bowflex)' },
  { id: 'kettlebell', label: 'Kettlebell' },
  { id: 'step', label: 'Stable exercise step' },
  { id: 'rope', label: 'Jump rope' },
  { id: 'bench', label: 'Stable workout bench' },
  { id: 'anchor', label: 'Secure band anchor' },
  { id: 'bike', label: 'Stationary bike' },
  { id: 'rower', label: 'Rowing machine' },
  { id: 'pullup-bar', label: 'Secure pull-up bar' },
  { id: 'cable-row', label: 'Cable row station (e.g. Bowflex)' },
  { id: 'lat-pulldown', label: 'Lat pulldown station (e.g. Bowflex)' },
] as const
export type Equipment = typeof equipmentOptions[number]['id']
export type TrainingLevel = 'starting' | 'regular' | 'experienced'
export interface EquipmentItem { id: string; name: string; type: Equipment | 'other' }
export type BarAbility = 'none' | 'hang' | 'pullups'
export interface ExerciseRule {
  favorite?: boolean
  excluded?: boolean
  reason?: string
  replacementId?: string
  ready?: boolean
}
export interface TrainingPreferences {
  avatarId: AvatarId | null
  workoutView: 'cards' | 'list'
  equipment: Equipment[]
  level: TrainingLevel
  minutes: number
  equipmentItems: EquipmentItem[]
  barAbility: BarAbility
  impact: boolean
  hiit: boolean
  power: boolean
  exerciseRules: Record<string, ExerciseRule>
  goal: 'balanced' | 'strength' | 'mobility' | 'conditioning'
  limitedPatterns: MovementPattern[]
}
export const defaultPreferences: TrainingPreferences = { avatarId: null, workoutView: 'cards', equipment: [], equipmentItems: [], barAbility: 'none', level: 'regular', minutes: 30, impact: false, hiit: false, power: false, exerciseRules: {}, goal: 'balanced', limitedPatterns: [] }
export function readPreferences(value: unknown): TrainingPreferences {
  if (!value || typeof value !== 'object') return { ...defaultPreferences }
  const p = value as Partial<TrainingPreferences>
  return {
    avatarId: normalizeAvatarId(p.avatarId),
    workoutView: p.workoutView === 'list' ? 'list' : 'cards',
    equipment: Array.isArray(p.equipment) ? equipmentOptions.filter(e => p.equipment?.includes(e.id)).map(e => e.id) : [],
    equipmentItems: Array.isArray(p.equipmentItems) ? p.equipmentItems.filter((item): item is EquipmentItem =>
      !!item && typeof item.id === 'string' && typeof item.name === 'string' &&
      (item.type === 'other' || equipmentOptions.some(e => e.id === item.type))
    ).map(item => ({ ...item, name: item.name.trim().slice(0, 80) })) : [],
    barAbility: p.barAbility === 'hang' || p.barAbility === 'pullups' ? p.barAbility : 'none',
    level: p.level === 'starting' || p.level === 'experienced' ? p.level : 'regular',
    minutes: typeof p.minutes === 'number' && p.minutes >= 10 && p.minutes <= 60 ? Math.round(p.minutes / 5) * 5 : 30,
    impact: p.impact === true,
    hiit: p.hiit === true,
    power: p.power === true,
    exerciseRules: p.exerciseRules && typeof p.exerciseRules === 'object' && !Array.isArray(p.exerciseRules)
      ? Object.fromEntries(Object.entries(p.exerciseRules).filter(([id, rule]) => /^[a-z0-9-]{1,80}$/.test(id) && rule && typeof rule === 'object').map(([id, rule]) => [id, {
        favorite: rule.favorite === true, excluded: rule.excluded === true, ready: rule.ready === true,
        reason: typeof rule.reason === 'string' ? rule.reason.slice(0, 80) : undefined,
        replacementId: typeof rule.replacementId === 'string' ? rule.replacementId.slice(0, 80) : undefined,
      }])) : {},
    goal: p.goal === 'strength' || p.goal === 'mobility' || p.goal === 'conditioning' ? p.goal : 'balanced',
    limitedPatterns: Array.isArray(p.limitedPatterns) ? p.limitedPatterns.filter((v): v is MovementPattern => typeof v === 'string' && movementPatterns.includes(v as MovementPattern)) : [],
  }
}
export const movementPatterns: MovementPattern[] = ['horizontal-push','vertical-push','horizontal-pull','vertical-pull','squat','hinge','lunge','anti-extension','anti-rotation','anti-lateral','spinal-stability','trunk-flexion','hip-mobility','spine-mobility','ankle','shoulder','wrist','balance','coordination','functional','flexibility','conditioning','power']
export function availableEquipment(prefs: TrainingPreferences): Equipment[] {
  return [...new Set([...prefs.equipment, ...prefs.equipmentItems.flatMap(item => item.type === 'other' ? [] : [item.type])])]
}
type Dose = 'reps' | 'side' | 'hold' | 'hold-side' | 'interval' | 'stretch'
type Pattern = 'squat' | 'hinge' | 'single-leg' | 'push' | 'pull' | 'shoulder' | 'core' | 'ankle' | 'wrist' | 'spine' | 'hip' | 'conditioning'
interface Movement extends Exercise {
  source: string
  frames: 'pair' | 'hold' | 'triple'
  pattern: Pattern
  dose: Dose
  requires: Equipment[]
}
function movement(id: string, name: string, kind: ExerciseKind, pattern: Pattern, dose: Dose, focus: string, cue: string, easier: string, harder: string, requires: Equipment[] = [], source = id, frames: 'pair' | 'hold' | 'triple' = 'pair', support = ''): Movement {
  const equipment = [...requires.map(e => equipmentOptions.find(o => o.id === e)!.label), ...(support ? [support] : [])].join(' · ') || 'None'
  const record: Movement = { id, name, kind, pattern, dose, focus, cue, easier, harder, requires, source, frames, media: { source, frames }, trackingUnit: ['hold','hold-side','stretch','interval'].includes(dose) ? 'seconds' : 'reps', equipment, illustration: 'mobility', prescription: dose === 'hold' ? '2 × 15–25 sec' : dose === 'hold-side' ? '2 × 15–25 sec each side' : dose === 'interval' ? '2–4 rounds · 20–40 sec' : dose === 'stretch' ? '1–2 × 20 sec each side' : dose === 'side' ? '2 × 8 each side' : '2 × 8–12 reps', duration: 'See sets' }
  record.details = exerciseDetails(record, pattern)
  return record
}

const ace = 'https://www.acefitness.org/resources/everyone/exercise-library/'
function referenceMovement(id: string, name: string, kind: ExerciseKind, pattern: Pattern, dose: Dose, focus: string,
  cue: string, easier: string, harder: string, url: string, requires: Equipment[] = []): Movement {
  const record = movement(id, name, kind, pattern, dose, focus, cue, easier, harder, requires)
  delete record.media
  record.demoUrl = url
  return record
}

function illustratedMovement(id: string, name: string, kind: ExerciseKind, pattern: Pattern, dose: Dose, focus: string,
  cue: string, easier: string, harder: string, requires: Equipment[] = []): Movement {
  const record = movement(id, name, kind, pattern, dose, focus, cue, easier, harder, requires)
  delete record.media
  return record
}

export const exerciseLibrary: Movement[] = [
  movement('bodyweight-squat','Bodyweight squat','strength','squat','reps','Knees · hips · quads','Sit hips down and back, keep feet grounded, then stand. Use a depth you control.','Squat to a sturdy chair.','Pause at the bottom or add load.'),
  movement('box-squat','Chair squat','strength','squat','reps','Knees · hips · quads','Touch a stable chair lightly with your hips, then stand without rocking.','Use a higher chair and hand support.','Lower slowly without sitting fully.',[],'box-squat','pair','Sturdy chair'),
  movement('goblet-squat','Goblet squat','strength','squat','reps','Knees · hips · quads','Hold one weight at chest height, sit between your hips and stand with feet grounded.','Use a lighter weight or chair squat.','Add a small amount of weight after steady sets.',['dumbbells']),
  movement('kettlebell-goblet-squat','Kettlebell goblet squat','strength','squat','reps','Knees · hips · quads','Hold the bell at chest height, squat to a comfortable depth and stand tall.','Use a lighter bell.','Increase load gradually.',['kettlebell']),
  movement('reverse-lunge','Reverse lunge','strength','single-leg','side','Knees · hips · balance','Step back, bend both knees within a comfortable range, and push through the front foot to return.','Hold a counter and shorten the step.','Add a slow pause near the bottom.'),
  movement('dumbbell-reverse-lunge','Dumbbell reverse lunge','strength','single-leg','side','Knees · hips · balance','Hold light weights at your sides. Step back, bend both knees within a comfortable range, then push through your front foot to stand.','Set the weights down and hold a counter.','Increase load gradually.',['dumbbells']),
  movement('lateral-lunge','Lateral lunge','strength','single-leg','side','Hips · knees · inner thighs','Step sideways, bend the stepping knee and send hips back; push back to center.','Take a smaller step.','Increase depth gradually.'),
  movement('step-ups','Step-up','strength','single-leg','side','Knees · hips · calves','Place the whole foot on a stable low step, rise through that leg and step down slowly.','Use a lower step and hold a rail.','Increase control on the descent.',['step']),
  movement('dumbbell-romanian-deadlift','Dumbbell Romanian deadlift','strength','hinge','reps','Hips · hamstrings · back','With weights close to your legs, soften knees and send hips back. Stand tall without rounding your back.','Use lighter weights and a shorter range.','Increase load gradually.',['dumbbells']),
  movement('kettlebell-romanian-deadlift','Kettlebell Romanian deadlift','strength','hinge','reps','Hips · hamstrings · back','Hold the bell in both hands. Send hips back with a long spine, then stand tall.','Use a lighter bell and shorter range.','Increase load gradually.',['kettlebell']),
  movement('dumbbell-shoulder-press','Seated shoulder press','strength','shoulder','reps','Shoulders · arms','Sit upright with a supported back. Press light weights overhead within a comfortable range, then lower slowly.','Use lighter weights or a shorter range.','Increase load gradually.',['dumbbells','bench'],'dumbbell-shoulder-press','pair'),
  movement('glute-bridge-march','Bridge with alternating lifts','strength','hinge','side','Hips · glutes · core','Lift into a bridge, then raise one foot a little without dropping or twisting your hips. Lower and switch.','Keep both feet down for a glute bridge.','Pause briefly with one foot lifted.'),
  movement('glute-bridge','Glute bridge','strength','hinge','reps','Hips · glutes · back','Lie with knees bent and feet flat. Press through feet to lift hips without arching your lower back.','Lift only a little.','Pause at the top for two seconds.'),
  movement('bodyweight-good-mornings','Hip hinge','strength','hinge','reps','Hips · hamstrings · back','Soften knees, send hips back with a long spine, then squeeze glutes to stand.','Practice reaching hips toward a wall.','Slow the lowering phase.'),
  movement('bird-dog','Bird dog','strength','core','side','Back · core · shoulders','From hands and knees, reach opposite arm and leg without twisting. Return and switch.','Lift only an arm or leg.','Pause for two seconds with hips level.'),
  movement('dead-bug','Dead bug','strength','core','side','Core · back · hips','Lie on your back, arms up and knees bent. Lower opposite arm and leg while keeping your back comfortable.','Tap one heel down at a time.','Reach farther without losing control.'),
  movement('scap-push-ups','Scapular push-up','strength','shoulder','reps','Shoulders · upper back · wrists','From a high plank, keep elbows straight. Let your chest sink slightly between the shoulders, then push the floor away.','Do the same motion with hands on a wall.','Pause briefly as you push away.'),
  movement('dumbbell-floor-press','Dumbbell floor press','strength','push','reps','Chest · shoulders · arms','Lie on the floor with knees bent. Press the weights up from beside your chest, then lower until your upper arms gently touch the floor.','Use lighter weights or a wall push-up.','Increase load gradually.',['dumbbells']),
  movement('band-chest-press','Band chest press','strength','push','reps','Chest · shoulders · arms','Secure the band behind you at chest height. Step into a stable stance and press forward, then return slowly.','Use a lighter band.','Pause briefly with arms extended.',['band','anchor']),
  movement('kettlebell-press','Kettlebell shoulder press','strength','shoulder','side','Shoulders · arms','Hold the bell at one shoulder with a straight wrist. Press overhead without leaning, lower slowly and switch sides.','Use a lighter bell or a comfortable wall push-up.','Increase load gradually.',['kettlebell']),
  movement('wall-push-up','Wall push-up','strength','push','reps','Chest · shoulders · wrists','Place hands on a wall at chest height. Bend elbows to bring your chest closer, then press away.','Stand closer to the wall.','Move feet farther away.'),
  movement('incline-push-up','Incline push-up','strength','push','reps','Chest · shoulders · wrists','Place hands on a solid counter, keep your body straight and lower your chest toward it. Press back up.','Use a wall or higher surface.','Use a lower stable surface.',[],'incline-push-up','pair','Stable counter or bench'),
  movement('push-up','Floor push-up','strength','push','reps','Chest · shoulders · wrists','Brace your body in a straight line, lower your chest with elbows angled back, then press up.','Use an incline or wall.','Lower for three seconds.'),
  movement('prone-w-raise','Prone W raise','strength','pull','reps','Upper back · shoulders','Lie face down, bend elbows into a W and gently lift hands and elbows while keeping neck relaxed.','Lift a smaller distance.','Pause at the top.'),
  movement('pull-up','Pull-up','strength','pull','reps','Upper back · arms · grip','Grip the secure bar overhand, pull up without swinging, then lower under control.','Use a band row instead if you cannot control the descent.','Add a brief pause at the top.',['pullup-bar']),
  movement('dead-hang','Supported bar hang','strength','core','hold','Grip · shoulders · core','The image shows a full hang. Grip a secure bar with both hands and keep feet on a stable support to take some weight. Breathe steadily.','Keep more weight on your feet.','Reduce foot support gradually only if comfortable.',['pullup-bar'],'dead-hang','hold','Stable foot support'),
  movement('seated-cable-row','Seated cable row','strength','pull','reps','Upper back · arms','Use the low pulley and a secure seat. Pull the handle toward your lower ribs without rocking, then return slowly.','Use lighter resistance.','Increase resistance gradually.',['cable-row']),
  movement('lat-pulldown','Lat pulldown','strength','pull','reps','Upper back · shoulders · arms','Use a high pulley and secure seat. Pull the bar toward your upper chest, then return slowly.','Use lighter resistance.','Pause briefly at the bottom.',['lat-pulldown']),
  movement('band-lat-pulldown','Band lat pulldown','strength','pull','reps','Upper back · shoulders · arms','Kneel or sit beneath a secure overhead band anchor. Pull elbows down toward your sides, then return slowly.','Use a lighter band.','Pause briefly at the bottom.',['band','anchor']),
  movement('band-row','Band row','strength','pull','reps','Upper back · shoulders','Sit with the band securely around your feet, pull elbows back and return slowly. Keep the band away from your face.','Use a lighter band.','Increase resistance gradually.',['band']),
  movement('dumbbell-row','Supported dumbbell row','strength','pull','side','Upper back · shoulders','Support one hand on a sturdy bench, hinge at the hips and pull the weight toward your hip. Lower slowly.','Use a lighter weight.','Pause at the top.',['dumbbells','bench'],'dumbbell-row','pair'),
  movement('kettlebell-row','Kettlebell row','strength','pull','side','Upper back · hips · shoulders','Support one hand on a sturdy bench, keep your back long and pull the bell toward your hip.','Use a lighter bell.','Pause at the top.',['kettlebell','bench'],'kettlebell-row','pair'),
  movement('band-external-rotation','Band external rotation','strength','shoulder','side','Shoulders · rotator cuff','Anchor the band securely at elbow height. Keep elbow tucked and rotate your forearm outward slowly.','Use a lighter band.','Pause briefly at the end.',['band','anchor'],'band-external-rotation','pair'),
  movement('band-pallof-press','Pallof press','strength','core','side','Core · shoulders · back','Stand sideways to a secure band anchor. Press hands forward and resist twisting, then return.','Stand closer to the anchor.','Pause with arms extended.',['band','anchor'],'band-pallof-press','pair'),
  movement('wall-sit','Wall sit','strength','squat','hold','Knees · quads · hips','Lean against a wall and slide down only as far as comfortable. Hold while breathing normally, then stand.','Hold higher and for less time.','Add a few seconds gradually.',[],'wall-sit','hold','Wall'),
  movement('knee-side-plank','Knee side plank','strength','core','hold-side','Core · hips · shoulders','Lie on your side with knees bent and elbow under shoulder. Lift hips and hold without holding your breath.','Lift briefly, then rest.','Progress to a straight-leg side plank.',[],'knee-side-plank','hold'),
  movement('side-plank','Side plank','strength','core','hold-side','Core · hips · shoulders','Support yourself on one forearm with legs straight. Lift hips into a line and breathe steadily.','Bend your knees for support.','Add a few seconds gradually.',[],'side-plank','hold'),
  movement('supported-calf-raise','Supported calf raise','strength','ankle','reps','Calves · ankles','Hold a stable counter on flat ground. Rise onto your toes and lower slowly. The illustration shows a step; start on the floor.','Lift a little less and keep both hands on support.','Pause at the top.',[],'calf-raises','pair','Counter'),
  movement('calf-raises','Calf raise on a step','strength','ankle','reps','Calves · ankles','Hold a sturdy rail and rise onto the balls of your feet on a stable step. Lower slowly within a comfortable range.','Do raises on flat ground beside a counter.','Pause at the top.', ['step'],'calf-raises','pair','Stable rail'),
  movement('wall-tibialis-raise','Wall toe raise','strength','ankle','reps','Shins · ankles','Lean your back against a wall with feet slightly forward. Lift toes while heels stay down, then lower.','Stand closer to the wall.','Move feet slightly farther forward.',[],'wall-tibialis-raise','pair','Wall'),
  movement('ankle-rocks','Kneeling ankle rocks','mobility','ankle','side','Ankles · calves','Kneel on a cushion with one foot forward. Guide the knee over the toes while keeping the heel down, then return.','Use a smaller range or hold a counter.','Pause briefly at the forward position.'),
  movement('thoracic-rotations','Thread and rotate','mobility','spine','side','Upper back · shoulders','From hands and knees, place one hand behind your head. Rotate that elbow toward the ceiling, then return without shifting hips.','Use a smaller rotation.','Pause at the top.'),
  movement('side-lying-leg-raise','Side-lying leg raise','strength','hip','side','Outer hips · glutes','Lie on your side with legs long. Lift the top leg without rolling your pelvis back, then lower slowly.','Lift only a little.','Pause at the top.'),
  movement('kneeling-hip-flexor-stretch','Kneeling hip flexor stretch','mobility','hip','stretch','Front of hips · thighs','Kneel on a cushion, gently tuck your pelvis and shift forward until you feel a mild stretch at the front of the back hip.','Use a standing split stance if kneeling is uncomfortable.','Hold a little longer without forcing.',[],'kneeling-hip-flexor-stretch','hold','Cushion'),
  movement('wrist-extensor-stretch','Wrist extensor stretch','mobility','wrist','stretch','Wrists · forearms','Extend one arm palm down. Gently bend the wrist with the other hand until you feel a mild stretch.','Reduce pressure.','Hold gently a little longer.',[],'wrist-extensor-stretch','hold'),
  movement('wrist-flexor-stretch','Wrist flexor stretch','mobility','wrist','stretch','Wrists · forearms','Extend one arm palm up. Gently draw the fingers back with the other hand until you feel a mild stretch.','Reduce pressure.','Hold gently a little longer.',[],'wrist-flexor-stretch','hold'),
  movement('dumbbell-wrist-curl','Wrist curl','strength','wrist','reps','Wrists · forearms','Rest forearms on thighs with palms up and wrists free. Curl a light weight at the wrist, then lower slowly.','Use a very light weight.','Increase resistance in small steps.',['dumbbells']),
  movement('dumbbell-reverse-wrist-curl','Reverse wrist curl','strength','wrist','reps','Wrists · forearms','Rest forearms on thighs, palms down. Lift a light weight by extending the wrist, then lower slowly.','Use a very light weight.','Pause briefly at the top.',['dumbbells']),
  movement('stationary-bike','Stationary cycling','cardio','conditioning','interval','Heart · legs · stamina','Adjust the seat so your knee stays slightly bent at the bottom of the pedal stroke. Pedal smoothly and adjust resistance to a comfortable effort.','Reduce resistance and pace.','Increase resistance a little while maintaining control.',['bike'],'stationary-bike','hold'),
  movement('rowing-machine','Rowing machine intervals','cardio','conditioning','interval','Heart · legs · back','Drive with legs first, then lean slightly back and pull the handle to your lower ribs. Return arms, body, then knees.','Use light resistance and slow strokes.','Increase pace while keeping the sequence smooth.',['rower']),
  movement('step-jack','Step jack','cardio','conditioning','interval','Heart · coordination · hips','Step one foot out as arms rise, return to center, then switch sides. Keep a steady pace.','Keep arms below shoulder height.','Increase pace while staying controlled.',[],'step-jack','triple'),
  movement('jump-rope','Jump rope','cardio','conditioning','interval','Heart · calves · ankles','Turn the rope with your wrists and make small, soft jumps. Stop if landings become heavy or painful.','Use step jacks without jumping.','Add a short interval before increasing speed.',['rope']),
  movement('mountain-climbers','Mountain climbers','cardio','conditioning','interval','Core · shoulders · heart','From a high plank, bring one knee forward at a time. Keep shoulders over hands and hips steady.','Use a slow pace or step jacks.','Increase pace only while form stays steady.'),
  movement('suitcase-carry','Suitcase carry','strength','core','side','Core · grip · hips','Hold a weight at one side, stand tall and walk slowly without leaning. Switch hands.','Use a lighter weight and shorter distance.','Walk a little farther with good posture.',['dumbbells'],'suitcase-carry','pair','Clear walking space'),
  referenceMovement('cat-cow','Cat cow','mobility','spine','side','Spine · upper back','Start on hands and knees. Exhale and gently round your back; inhale and return through a comfortable arch.','Use a smaller seated spinal motion.','Move slowly through a comfortable range.',ace+'15/cat-cow/'),
  referenceMovement('front-plank','Forearm plank','strength','core','hold','Abdominals · shoulders','Place forearms under shoulders. Lift into a straight line and breathe; lower before your back sags.','Keep knees down or use a wall.','Add a few controlled seconds.',ace+'32/front-plank/'),
  illustratedMovement('reverse-crunch','Reverse crunch','strength','core','reps','Abdominals · hips','Lie on your back with knees bent. Gently curl your pelvis toward your ribs, then lower without swinging.','Keep feet down and practice a small pelvic tilt.','Slow the lowering phase.'),
  referenceMovement('bear-crawl','Bear crawl','balance','conditioning','side','Shoulders · hips · core','Start on hands and knees. Lift knees slightly and take small opposite hand and foot steps, keeping hips level.','Keep knees down and shift weight gently.','Increase the distance slowly.',ace+'150/bear-crawl/'),
  referenceMovement('single-leg-balance','Supported single-leg balance','balance','single-leg','hold-side','Hips · ankles · balance','Stand beside a sturdy counter. Hold it lightly, lift one foot a little and keep your hips level. Set it down and switch.','Keep both feet down in a staggered stance.','Use less hand support only when steady.','https://www.acefitness.org/resources/pros/expert-articles/9158/ankles-knees-and-hips-10-joint-friendly-exercises-for-the-lower-extremity/'),
  referenceMovement('single-leg-rdl','Single-arm single-leg RDL','strength','hinge','side','Hamstrings · glutes · balance','Hold a light dumbbell opposite the standing leg. Soften the knee and hinge at the hip as the other leg moves back. Return without twisting.','Use a wall for support and practice a two-leg hinge.','Increase load only after controlled repetitions.',ace+'127/single-arm-single-leg-romanian-dead-lift/',['dumbbells']),
  referenceMovement('bulgarian-split-squat','Bulgarian split squat','strength','single-leg','side','Quadriceps · glutes · balance','Place the rear foot on a stable low bench. Bend the front knee in a comfortable range, then stand through the front foot.','Keep both feet on the floor for a reverse lunge.','Add light load after controlled sets.',ace+'366/bulgarian-split-squat/',['bench','dumbbells']),
  referenceMovement('standing-chest-stretch','Standing chest stretch','mobility','shoulder','stretch','Chest · shoulders','Stand tall and gently draw your shoulders back without arching. Open the chest to mild tension, then relax.','Keep arms by your sides.','Hold comfortably without forcing.',ace+'209/standing-chest-stretch/'),
  referenceMovement('side-lying-quad-stretch','Side lying quadriceps stretch','mobility','single-leg','stretch','Quadriceps · thighs','Lie on your side with hips stacked. Gently bend the top knee and hold the foot only if comfortable. Release and switch.','Use a towel around the foot or skip the hold.','Maintain a gentle hold.',ace+'149/side-lying-quadriceps-stretch/'),
  referenceMovement('standing-calf-stretch','Standing calf stretch','mobility','ankle','stretch','Calves · ankles','Place hands on a wall and step one foot back. Keep the rear heel down and lean forward gently. Switch sides.','Shorten the stance.','Hold gently without bouncing.',ace+'152/standing-dorsi-flexion-calf-stretch/'),
  referenceMovement('kneeling-lat-stretch','Kneeling lat stretch','mobility','shoulder','stretch','Lats · shoulders','Kneel in front of a stable bench. Rest hands on it and ease hips back while keeping your spine comfortable.','Use a higher surface or smaller range.','Hold gently while breathing.',ace+'141/kneeling-lat-stretch-w-bench/',['bench']),
  movement('ninety-ninety-hip-stretch','90/90 hip stretch','mobility','hip','stretch','Hips · glutes','Sit with both knees bent to comfortable angles. Stay tall and gently lean toward the front leg without forcing the hips. Switch sides.','Sit on a cushion or reduce the angle.','Hold comfortably without forcing.',[],'ninety-ninety-hip-stretch','hold'),

  illustratedMovement('split-squat','Split squat','strength','single-leg','side','Quadriceps · glutes','Stand in a staggered stance. Bend both knees to lower straight down, then press through the front foot to rise. Switch sides.','Hold a counter and shorten the range.','Lower slowly or add light resistance.'),
  illustratedMovement('step-down','Supported step-down','strength','single-leg','side','Quadriceps · hips · balance','Stand on a stable low step beside a rail. Bend the standing knee to tap the other heel down, then rise. Switch sides.','Use a lower step and hold the rail.','Slow the descent without losing control.',['step']),
  illustratedMovement('single-leg-bridge','Single-leg glute bridge','strength','hinge','side','Glutes · hamstrings · core','Lie with one foot planted and the other knee lifted. Press through the planted foot to lift your hips without twisting, then lower. Switch sides.','Keep both feet on the floor.','Pause briefly at the top.'),
  illustratedMovement('pike-push-up','Pike push-up','strength','shoulder','reps','Shoulders · triceps','From hands and feet, lift hips into an inverted V. Bend elbows to lower your head toward the floor, then press away.','Use a smaller bend or a light overhead press.','Use a slower controlled descent.'),
  illustratedMovement('shoulder-taps','Controlled shoulder taps','strength','core','side','Core · shoulders · wrists','From a high plank, lift one hand to touch the opposite shoulder. Replace it without twisting your hips and switch.','Tap from your knees or against a wall.','Narrow the feet only if steady.'),
  illustratedMovement('open-book','Open book rotation','mobility','spine','side','Upper back · shoulders','Lie on your side with knees bent and arms reaching forward. Open the top arm toward the other side while keeping knees together. Return and switch.','Use a smaller comfortable rotation.','Pause briefly without forcing.'),
  illustratedMovement('hip-transitions','90/90 hip transitions','mobility','hip','side','Hips · glutes','Sit with knees bent and feet apart. With hands behind you for support, gently turn both knees to one side, return and switch.','Keep the range small and use your hands.','Use less hand support as control improves.'),
  illustratedMovement('shoulder-circles','Controlled shoulder circles','mobility','shoulder','side','Shoulders · upper back','Stand tall with one arm relaxed. Circle it slowly forward through a comfortable range without arching your back. Reverse and switch arms.','Make smaller circles.','Increase the range only while comfortable.'),
  illustratedMovement('wrist-circles','Controlled wrist circles','mobility','wrist','side','Wrists · forearms','Support one forearm with the other hand. Slowly circle the wrist in each direction without forcing the range. Switch hands.','Make smaller circles.','Move through a comfortable full circle.'),
  illustratedMovement('hamstring-stretch','Seated hamstring stretch','mobility','hip','stretch','Hamstrings · thighs','Sit on a stable chair with one heel forward and knee soft. Hinge gently at the hips until you feel mild tension in the back of the thigh. Switch sides.','Sit taller and bend the knee more.','Hold gently without bouncing.'),
  illustratedMovement('figure-four-stretch','Reclined figure four stretch','mobility','hip','stretch','Glutes · hips','Lie on your back with knees bent. Rest one ankle over the opposite thigh and gently draw the supporting thigh toward you. Release and switch.','Keep the supporting foot on the floor.','Hold at mild tension without pulling the knee.'),
  illustratedMovement('balance-reach','Supported single-leg reach','balance','single-leg','side','Hips · ankles · balance','Stand beside a counter and hold it. Shift weight onto one foot and reach the other foot gently forward, then return. Switch sides.','Keep the reaching toes on the floor.','Reach a little farther while steady.'),
  illustratedMovement('tandem-stance','Supported tandem stance','balance','single-leg','hold-side','Hips · ankles · balance','Stand beside a counter. Place one foot just ahead of the other, keeping a little space between them. Hold steadily, then switch feet.','Widen the stance and hold the counter.','Narrow the stance only when steady.'),
  illustratedMovement('lateral-step','Controlled lateral steps','balance','conditioning','side','Hips · coordination','Stand beside a clear support. Step sideways, bring the other foot toward it without crossing, then return. Keep the steps controlled.','Take shorter steps beside a counter.','Increase the distance while staying steady.'),
  illustratedMovement('fast-chair-stand','Quick chair stand','strength','squat','reps','Quadriceps · glutes','Sit on a stable chair with feet grounded. Stand up briskly without jumping, then sit down slowly with control.','Use a higher chair and hand support.','Keep the descent controlled as you stand faster.'),
  illustratedMovement('child-pose','Supported child pose','mobility','spine','stretch','Back · shoulders','Kneel with a cushion if needed. Ease hips toward heels and reach hands forward on a stable surface. Breathe gently without forcing the knees or back.','Rest hands on a chair and keep hips higher.','Hold gently for a little longer.'),
  illustratedMovement('easy-walk','Easy walk','cardio','conditioning','interval','Heart · legs','Walk at an easy pace on a clear, level surface. Gradually increase the pace only if comfortable.','Slow down or walk indoors.','Walk a little longer at a comfortable pace.'),
  referenceMovement('chin-up','Chin-up','strength','pull','reps','Lats · biceps','Grip a secure bar underhand. Pull up without swinging, then lower slowly.','Use a pulldown or supported variation.','Pause briefly at the top.',ace+'190/chin-ups/',['pullup-bar']),

]

function dateKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
}
export function weekStart(date: Date) {
  const d = new Date(date); d.setHours(0,0,0,0); d.setDate(d.getDate() - (d.getDay()+6)%7); return d
}
export function trainingStage(logs: WorkoutLog[], member: MemberId, date = new Date()) {
  const current = weekStart(date).getTime()
  const weeks = new Map<number, WorkoutLog[]>()
  for (const log of logs) {
    if (log.memberId !== member || !log.workoutId.startsWith('training-')) continue
    const time = new Date(log.completedAt)
    if (!Number.isFinite(time.getTime())) continue
    const start = weekStart(time).getTime()
    if (start >= current) continue
    weeks.set(start, [...(weeks.get(start) ?? []), log])
  }
  let stage = 0
  for (const [, entries] of [...weeks].sort((a,b) => a[0]-b[0])) {
    if (entries.some(e => e.discomfort)) { stage = Math.max(0, stage-1); continue }
    const strength = entries.filter(e => [1,3,5].includes(Number(e.workoutId.split('-').slice(-1)[0])))
    const days = new Set(strength.map(e => dateKey(new Date(e.completedAt))))
    if (days.size >= 2 && strength.every(e => e.rpe !== undefined && e.rpe <= 6 && e.performance?.some(p => p.controlled && p.comfortable))) stage = Math.min(3, stage+1)
  }
  return stage
}

const byId = new Map(exerciseLibrary.map(e => [e.id, e]))
function intervalRounds(prefs: TrainingPreferences, stage: number) {
  return Math.min(8, Math.max(2, Math.round(prefs.minutes / 10) + 2) + stage)
}
function withDose(id: string, prefs: TrainingPreferences, stage: number, logs: WorkoutLog[] = []): Exercise {
  const e = byId.get(id)!
  const base = prefs.level === 'starting' ? 1 : prefs.level === 'experienced' ? 3 : 2
  const ready = hasReadiness(id, logs) ? Math.min(2, Math.max(1, stage)) : 0
  const sets = Math.min(5, base + (prefs.goal === 'strength' && ready > 0 ? 1 : 0) + (ready >= 2 ? 1 : 0) + (prefs.minutes >= 35 ? 1 : 0) + (prefs.minutes >= 50 ? 1 : 0))
  const reps = Math.min(14, 7 + (prefs.level === 'starting' ? 0 : prefs.level === 'experienced' ? 3 : 1) + ready * 2)
  const seconds = 15 + ready * 5 + (prefs.level === 'experienced' ? 5 : 0)
  let prescription = `${sets} × ${reps} reps`
  if (id === 'pull-up') prescription = `${Math.min(3, sets)} × ${Math.min(5, 2 + stage)} controlled reps`
  if (e.dose === 'side') prescription = `${sets} × ${reps} each side`
  if (e.dose === 'hold-side') prescription = `${sets} × ${seconds} sec each side`
  if (e.dose === 'hold') prescription = `${sets} × ${seconds} sec hold`
  if (e.dose === 'stretch') prescription = `1 × ${seconds} sec each side`
  if (e.dose === 'interval') prescription = `${intervalRounds(prefs, stage)} rounds · ${20 + stage*5} sec work / 40 sec easy`
  return { ...e, prescription, duration: e.dose === 'interval' ? 'Intervals' : 'Rest as needed' }
}

export function buildTrainingWeek(prefs: TrainingPreferences, logs: WorkoutLog[], member: MemberId, date = new Date()): WorkoutPlan[] {
  const stage = trainingStage(logs, member, date)
  const available = availableEquipment(prefs)
  const has = (item: Equipment) => available.includes(item)
  const squat = has('kettlebell') ? 'kettlebell-goblet-squat' : has('dumbbells') ? 'goblet-squat' : prefs.level === 'starting' ? 'box-squat' : 'bodyweight-squat'
  const pull = has('cable-row') ? 'seated-cable-row' : has('band') ? 'band-row' : has('dumbbells') && has('bench') ? 'dumbbell-row' : has('kettlebell') && has('bench') ? 'kettlebell-row' : 'prone-w-raise'
  const verticalPull = has('pullup-bar') && prefs.barAbility === 'pullups' ? 'pull-up' : has('lat-pulldown') ? 'lat-pulldown' : has('band') && has('anchor') ? 'band-lat-pulldown' : undefined
  const push = prefs.level === 'starting' ? 'wall-push-up' : prefs.level === 'experienced' ? 'push-up' : 'incline-push-up'
  const weightedPush = has('dumbbells') ? 'dumbbell-floor-press' : has('band') && has('anchor') ? 'band-chest-press' : push
  const single = has('step') ? 'step-ups' : has('dumbbells') && prefs.level === 'experienced' ? 'dumbbell-reverse-lunge' : 'reverse-lunge'
  const interval = prefs.impact && has('rope') ? 'jump-rope' : has('bike') ? 'stationary-bike' : has('rower') ? 'rowing-machine' : 'step-jack'
  const intervalB = has('rower') ? 'rowing-machine' : has('bike') ? 'stationary-bike' : interval
  const personalLogs = logs.filter(l => l.memberId === member)
  const canHiit = prefs.hiit && prefs.level !== 'starting' &&
    [interval, intervalB].every(id => hasReadiness(id, personalLogs))
  const warm = ['ankle-rocks','thoracic-rotations']
  const strengthA = [squat,'glute-bridge',weightedPush,pull,'dead-bug','wall-tibialis-raise','wrist-extensor-stretch']
  const hinge = has('dumbbells') ? 'dumbbell-romanian-deadlift' : has('kettlebell') ? 'kettlebell-romanian-deadlift' : 'bodyweight-good-mornings'
  const shoulder = has('band') && has('anchor') ? 'band-external-rotation' : has('dumbbells') && has('bench') ? 'dumbbell-shoulder-press' : has('kettlebell') ? 'kettlebell-press' : 'scap-push-ups'
  const strengthB = [hinge,single,...(verticalPull ? [verticalPull] : []),push,has('pullup-bar') && prefs.barAbility === 'hang' ? 'dead-hang' : shoulder,'knee-side-plank','side-lying-leg-raise']
  const strengthC = [...(prefs.power && permitted(byId.get('fast-chair-stand')!, prefs, personalLogs) ? ['fast-chair-stand'] : []),squat,hinge,push,pull,'wall-sit',has('dumbbells') ? 'dumbbell-wrist-curl' : 'bird-dog',has('step') ? 'calf-raises' : 'supported-calf-raise']
  const unique = (ids: string[]) => [...new Set(ids)]
  const make = (day: number, title: string, kind: ExerciseKind, focus: string, ids: string[]): WorkoutPlan => {
    const limit = kind === 'cardio'
      ? (prefs.minutes <= 20 ? 3 : prefs.minutes <= 25 ? 4 : prefs.minutes <= 30 ? 5 : prefs.minutes <= 35 ? 6 : 7)
      : (prefs.minutes <= 15 ? 4 : prefs.minutes <= 20 ? 5 : prefs.minutes <= 25 ? 6 : prefs.minutes <= 30 ? 7 : prefs.minutes <= 35 ? 8 : 9)
    // Start with targeted movement prep, then the main work.
    const compactIds = prefs.minutes <= 15 && day === 1
      ? [squat, weightedPush, pull, 'dead-bug', ...ids] : ids
    const priorities = kind === 'strength' && prefs.goal === 'mobility'
      ? [warm[day % 2]!, 'cat-cow', ...compactIds]
      : kind === 'strength' && prefs.goal === 'conditioning'
      ? [warm[day % 2]!, ...compactIds.slice(0, 4), interval, ...compactIds.slice(4)]
      : [warm[day % 2]!, ...compactIds, ...warm]
    const selected = unique(priorities).slice(0, limit)
    const yesterday = new Date(date); yesterday.setDate(yesterday.getDate() - 1)
    const recentStrain = day === date.getDay() && personalLogs.some(l =>
      dateKey(new Date(l.completedAt)) === dateKey(yesterday) && (l.discomfort || (l.rpe ?? 0) >= 8))
    const recovery = kind === 'strength' && recentStrain
    const permittedIds = selectPermitted(recovery ? ['cat-cow','ankle-rocks','thoracic-rotations','single-leg-balance'] : selected, prefs, personalLogs)
    const guidance = kind === 'cardio'
      ? (canHiit ? 'Warm up for 3–5 minutes. During intervals aim for a challenging 7–8/10 effort, then recover until breathing settles. Cool down for 3 minutes.' : 'Warm up for 3–5 minutes. Keep intervals at a conversational effort; slow down during recovery. Cool down for 3 minutes.')
      : kind === 'strength' ? 'Move with control. Rest 60–90 seconds between sets, or longer if needed. Choose resistance that leaves a few good reps in reserve.'
      : 'Move slowly through a comfortable range and breathe normally. Take breaks whenever needed.'
    const equipmentNote = kind === 'strength' && pull === 'prone-w-raise'
      ? ' No horizontal pull equipment is selected; the prone W raise trains shoulder control. Add a band or row station for rows.' : ''
    const omissionNote = permittedIds.length < selected.length && !recovery ? ' Some movements were omitted because no compatible option meets your preferences.' : ''
    const verticalNote = day === 3 && !verticalPull ? ' Add a secure pulldown station or anchored band for vertical pulling.' : ''
    return { id: `training-${dateKey(weekStart(date))}-${day}`, title: recovery ? 'Recovery & mobility' : title, kind: recovery ? 'recovery' : kind, duration: prefs.minutes, focus: recovery ? 'Easy movement · recovery' : focus, day, guidance: recovery ? 'Recent effort or discomfort suggests an easy day. Rest if needed; seek guidance for concerning symptoms.' : guidance + equipmentNote + verticalNote + omissionNote, exercises: permittedIds.map(id => {
      const exercise = withDose(id, prefs, stage, personalLogs)
      if (!recovery && kind === 'cardio' && id === (day === 6 ? intervalB : interval) && canHiit) {
        return { ...exercise, prescription: `${intervalRounds(prefs, stage)} rounds · 20 sec work / 60 sec easy` }
      }
      return exercise
    }) }
  }
  return [
    make(0,'Mobility & recovery','recovery','Hips · spine · wrists',['ankle-rocks','thoracic-rotations','kneeling-hip-flexor-stretch','wrist-extensor-stretch','wrist-flexor-stretch']),
    make(1,'Full-body strength A','strength','Squat · push · pull · core',strengthA),
    make(2,'Conditioning intervals','cardio','Heart · ankles · coordination',[interval,'lateral-step','bird-dog','wall-tibialis-raise','side-lying-leg-raise','wrist-flexor-stretch', ...(prefs.impact && prefs.level !== 'starting' ? ['mountain-climbers'] : [])]),
    make(3,'Full-body strength B','strength','Hinge · single leg · shoulders',strengthB),
    make(4,'Joint mobility & control','mobility','Hips · ankles · spine · wrists',['thoracic-rotations','ankle-rocks','single-leg-balance','side-lying-leg-raise','bird-dog','kneeling-hip-flexor-stretch','wrist-flexor-stretch']),
    make(5,'Full-body strength C','strength','Legs · back · shoulders · core',strengthC),
    make(6,'Aerobic intervals & core','cardio','Heart · core · hips',[intervalB,'dead-bug','side-lying-leg-raise','wall-sit','wrist-flexor-stretch',...(has('dumbbells') ? ['suitcase-carry'] : [])]),
  ]
}

export function needsStrengthRecovery(logs: WorkoutLog[], member: MemberId, date = new Date()): boolean {
  const yesterday = new Date(date); yesterday.setDate(yesterday.getDate() - 1)
  const days = [dateKey(date), dateKey(yesterday)]
  return logs.some(log => {
    if (log.memberId !== member || !days.includes(dateKey(new Date(log.completedAt)))) return false
    const strengthDay = log.workoutId.startsWith('training-')
      ? [1,3,5].includes(Number(log.workoutId.split('-').slice(-1)[0]))
      : /strength|full-body/.test(log.workoutId)
    return strengthDay && (!log.exerciseIds?.length || log.exerciseIds.some(id => byId.get(id)?.kind === 'strength'))
  })
}

export function hasReadiness(id: string, logs: WorkoutLog[]): boolean {
  const latest = [...logs].filter(l => l.exerciseIds?.includes(id) || l.performance?.some(p => p.exerciseId === id))
    .sort((a,b) => Date.parse(b.completedAt) - Date.parse(a.completedAt))[0]
  if (latest && (latest.discomfort || (latest.rpe ?? 10) > 7 || !latest.performance?.some(p => p.exerciseId === id && p.controlled && p.comfortable))) return false
  const days = new Set(logs.filter(l => !l.discomfort && l.rpe !== undefined && l.rpe <= 7 &&
    l.performance?.some(p => p.exerciseId === id && p.controlled && p.comfortable))
    .map(l => dateKey(new Date(l.completedAt))))
  return days.size >= 2
}
export function permitted(exercise: Exercise, prefs: TrainingPreferences, logs: WorkoutLog[] = []): boolean {
  const item = byId.get(exercise.id)
  if (!item || prefs.exerciseRules[item.id]?.excluded || (item.details && prefs.limitedPatterns.includes(item.details.pattern))) return false
  if (!item.requires.every(e => availableEquipment(prefs).includes(e))) return false
  if (['pull-up','chin-up'].includes(item.id) && prefs.barAbility !== 'pullups') return false
  if (item.id === 'dead-hang' && prefs.barAbility === 'none') return false
  if (['jump-rope','mountain-climbers'].includes(item.id) && !prefs.impact) return false
  if (item.id === 'jump-rope' && !['supported-calf-raise','single-leg-balance'].every(id => hasReadiness(id, logs))) return false
  const details = item.details
  if (prefs.level === 'starting' && details?.difficulty === 'intermediate' && !hasReadiness(item.id, logs)) return false
  if (details && !['pull-up','chin-up'].includes(item.id) && !details.prerequisites.every(id => hasReadiness(id, logs))) return false
  if (details && (details.difficulty === 'advanced' || details.difficulty === 'expert')) {
    if (!prefs.exerciseRules[item.id]?.ready) return false
    // Pull-up readiness is recorded separately for a secure bar.
  }
  return true
}
function sameObjective(a: Movement, b: Movement) {
  if (a.kind !== b.kind || a.details?.pattern !== b.details?.pattern) return false
  if ((a.dose === 'stretch') !== (b.dose === 'stretch')) return false
  if (a.dose === 'stretch') {
    const region = (e: Movement) => e.focus.toLowerCase().split(' · ')[0] ?? ''
    const areas = (e: Movement) => e.focus.toLowerCase().split(' · ').join(' ')
    const tags = ['hip','glute','calf','ankle','wrist','forearm','shoulder','chest','lat','hamstring','quadriceps','thigh','back']
    return tags.some(t => region(a).includes(t) && areas(b).includes(t))
  }
  return true
}
export function alternativesFor(exercise: Exercise, prefs: TrainingPreferences, stage: number, excluded: string[], logs: WorkoutLog[] = []): Exercise[] {
  const original = byId.get(exercise.id)
  if (!original) return []
  return exerciseLibrary.filter(candidate =>
    sameObjective(original, candidate) &&
    candidate.id !== original.id && !excluded.includes(candidate.id) && permitted(candidate, prefs, logs)
  ).sort((a,b) => {
    const preference = Number(!!prefs.exerciseRules[b.id]?.favorite) - Number(!!prefs.exerciseRules[a.id]?.favorite)
    if (preference) return preference
    const easier = original.details?.regressions ?? []
    return Number(easier.includes(b.id)) - Number(easier.includes(a.id))
  })
    .map(candidate => withDose(candidate.id, prefs, stage, logs))
}
function selectPermitted(ids: string[], prefs: TrainingPreferences, logs: WorkoutLog[]): string[] {
  const selected: string[] = []
  for (const id of ids) {
    const item = byId.get(id)
    if (!item) continue
    const preferred = prefs.exerciseRules[id]?.replacementId
    const replacement = preferred ? byId.get(preferred) : undefined
    if (replacement && sameObjective(item, replacement) &&
      permitted(replacement, prefs, logs) && !selected.includes(replacement.id)) {
      selected.push(replacement.id); continue
    }
    if (permitted(item, prefs, logs) && !selected.includes(id)) { selected.push(id); continue }
    const alternative = alternativesFor(item, prefs, 0, [...selected, ...ids], logs)[0]
    if (alternative) selected.push(alternative.id)
  }
  return selected
}
