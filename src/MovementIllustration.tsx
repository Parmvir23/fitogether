type Point = [number, number]
type Limb = [Point, Point, Point]
type Pose = { head: Point; shoulder: Point; hip: Point; arms: [Limb, Limb]; legs: [Limb, Limb] }
const pose = (head: Point, shoulder: Point, hip: Point, arms: [Limb,Limb], legs: [Limb,Limb]): Pose => ({ head, shoulder, hip, arms, legs })
const stand = pose([112,22],[112,39],[112,83],[[[105,41],[100,65],[100,85]],[[119,41],[125,64],[126,84]]],[[[106,82],[105,116],[104,145]],[[118,82],[122,116],[124,145]]])
const split = pose([107,54],[108,70],[109,102],[[[102,72],[88,88],[96,103]],[[115,72],[126,88],[119,103]]],[[[104,102],[77,119],[76,146]],[[115,103],[143,124],[161,145]]])
const plank = pose([39,62],[57,74],[133,88],[[[59,76],[61,108],[58,142]],[[64,76],[72,107],[72,142]]],[[[131,88],[165,108],[192,140]],[[136,88],[173,109],[201,140]]])
const bridge = pose([35,130],[54,134],[119,105],[[[54,133],[78,140],[96,141]],[[58,132],[80,136],[99,137]]],[[[119,105],[153,88],[180,141]],[[125,106],[160,92],[188,141]]])
const seated = pose([91,48],[94,65],[100,115],[[[91,65],[75,91],[63,137]],[[100,65],[90,94],[80,139]]],[[[101,115],[134,118],[160,141]],[[105,115],[142,117],[177,140]]])
const lying = pose([34,124],[54,133],[123,135],[[[55,132],[88,122],[113,120]],[[56,132],[84,127],[111,125]]],[[[124,135],[155,100],[185,142]],[[128,135],[162,105],[192,142]]])
const poses: Record<string, [Pose,Pose]> = {
  'reverse-crunch': [lying, { ...lying, hip:[124,122], legs: [[[124,122],[112,89],[139,73]],[[128,122],[119,93],[146,78]]] }],
  'split-squat': [stand,split],
  'step-down': [pose([103,20],[104,38],[106,78],stand.arms,[[[103,78],[103,106],[104,128]],[[111,78],[124,105],[136,128]]]),
    pose([103,38],[105,55],[109,91],stand.arms,[[[105,91],[89,108],[104,128]],[[115,91],[137,113],[151,146]]])],
  'tandem-stance': [stand, { ...stand, legs: [[[106,82],[109,116],[111,145]],[[118,82],[111,116],[111,139]]] }],
  'lateral-step': [stand, { ...stand, legs: [[[106,82],[89,116],[77,145]],[[118,82],[132,116],[144,145]]] }],
  'fast-chair-stand': [pose([91,31],[94,49],[100,99],stand.arms,[[[101,99],[135,109],[135,145]],[[105,99],[142,110],[143,145]]]),stand],
  'child-pose': [pose([50,42],[63,55],[94,82],[[[63,55],[55,72],[50,90]],[[68,55],[68,75],[67,92]]],[[[94,82],[101,115],[128,139]],[[100,82],[111,115],[137,139]]]),
    pose([42,121],[59,127],[119,106],[[[59,127],[37,135],[19,140]],[[64,128],[43,139],[23,142]]],[[[119,106],[101,138],[143,142]],[[125,107],[112,138],[155,142]]])],
  'easy-walk': [stand, pose([112,22],[112,39],[112,83],[[[105,41],[87,62],[80,76]],[[119,41],[138,62],[148,77]]],[[[106,82],[86,116],[74,145]],[[118,82],[139,112],[154,144]]])],
  'single-leg-bridge': [lying, { ...bridge, legs: [[[119,105],[153,88],[180,141]],[[123,105],[142,76],[150,49]]] }],
  'pike-push-up': [
    pose([48,107],[61,98],[123,47],[[[61,98],[52,121],[47,143]],[[68,95],[65,119],[62,143]]],[[[123,47],[157,95],[193,141]],[[129,49],[164,96],[204,141]]]),
    pose([49,129],[66,111],[123,56],[[[66,111],[45,104],[46,142]],[[72,107],[65,105],[63,142]]],[[[123,56],[159,98],[193,141]],[[129,58],[165,98],[204,141]]])
  ],
  'shoulder-taps': [plank,{ ...plank, arms: [[[59,76],[61,108],[58,142]],[[64,76],[89,85],[65,77]]] }],
  'open-book': [lying,{ ...lying, arms: [[[55,132],[80,108],[100,88]],[[56,132],[38,106],[17,89]]] }],
  'hip-transitions': [seated,{ ...seated, legs: [[[101,115],[130,128],[156,141]],[[105,115],[119,136],[153,143]]] }],
  'shoulder-circles': [stand,{ ...stand, arms: [[[105,41],[84,28],[71,13]],stand.arms[1]] }],
  'wrist-circles': [stand,{ ...stand, arms: [[[105,41],[91,68],[116,72]],[[119,41],[130,67],[109,70]]] }],
  'hamstring-stretch': [seated,{ ...seated, head:[113,65], shoulder:[111,79], arms: [[[110,79],[127,100],[146,120]],[[116,79],[133,101],[152,122]]] }],
  'figure-four-stretch': [lying,{ ...lying, legs: [[[124,135],[155,100],[185,142]],[[128,135],[112,104],[153,107]]] }],
  'balance-reach': [stand,{ ...stand, legs: [[[106,82],[105,116],[104,145]],[[118,82],[144,103],[164,124]]] }],
}
export function hasIllustration(id: string) { return !!poses[id] }

function Figure({ p }: { p: Pose }) {
  const line = (points: Point[], color: string, width: number, key: string) =>
    <polyline key={key} points={points.map(x => x.join(',')).join(' ')} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round"/>
  const limb = (l: Limb, color: string, width: number, key: string) => line(l, color, width, key)
  return <g>
    {limb(p.legs[0], '#485e79', 13, 'back-leg')}{limb(p.arms[0], '#bb805e', 9, 'back-arm')}
    {line([p.shoulder,p.hip], '#556f91', 25, 'torso')}
    {line([p.hip,[(p.hip[0]+p.legs[1][1][0])/2,(p.hip[1]+p.legs[1][1][1])/2]], '#354a66', 17, 'shorts')}
    {limb(p.legs[1], '#597493', 13, 'front-leg')}{limb(p.arms[1], '#d39a77', 9, 'front-arm')}
    <circle cx={p.head[0]} cy={p.head[1]} r="11" fill="#d39a77"/>
    <path d={`M ${p.head[0]-11} ${p.head[1]} q 0 -16 14 -11 q 9 2 8 10 q -9 -6 -22 1`} fill="#394052"/>
    {[p.legs[0][2],p.legs[1][2]].map(([x,y],i) => <path key={i} d={`M ${x-5} ${y} l 13 0`} stroke="#354a66" strokeWidth="7" strokeLinecap="round"/>)}
  </g>
}
export function MovementIllustration({ id, name }: { id: string; name: string }) {
  const pair = poses[id]
  if (!pair) return null
  return <span className="pose-pair" role="img" aria-label={name + ' illustrated positions'}>
    {pair.map((p,i) => <span key={i}><svg viewBox="0 0 240 160" aria-hidden="true">
      <path d="M 10 151 H 230" stroke="#b0b9c6" strokeWidth="2"/>
      {id === 'fast-chair-stand' && <path d="M 72 111 H 108 V 117 H 78 V 151 H 72 Z" fill="#a5b0bd"/>}
      {id === 'step-down' && <path d="M 60 130 H 118 V 151 H 60 Z" fill="#a5b0bd"/>}<Figure p={p}/>
    </svg><small>{i ? 'Move' : 'Start'}</small></span>)}
  </span>
}
