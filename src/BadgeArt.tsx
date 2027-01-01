import { LockKeyhole } from 'lucide-react'

// Each milestone has its own engraved motif and enamel palette.
const designs: Record<string, { light: string; dark: string; glyph: string }> = {
  first: { light:'#e6b85d', dark:'#684420', glyph:'M7 20V4m0 1c5-4 8 4 13 0v9c-5 4-8-4-13 0 M4 20h6' },
  'strength-first': { light:'#e5845f', dark:'#692b2a', glyph:'M3 9v6m3-9v12m3-9v6m0-3h6m0-3v6m3-9v12m3-9v6' },
  'cardio-first': { light:'#57c8d7', dark:'#204d70', glyph:'M12 20 3 11C-1 4 8 1 12 7c4-6 13-3 9 4Z M3 12h5l2-4 3 8 3-4h5' },
  'mobility-first': { light:'#73c99d', dark:'#245c50', glyph:'M12 3v18M3 12h18M8 7l4-4 4 4M8 17l4 4 4-4M7 8l-4 4 4 4m10-8 4 4-4 4' },
  recovery: { light:'#a99ae9', dark:'#41386d', glyph:'M16 3a9 9 0 1 0 5 15A10 10 0 0 1 16 3ZM18 4l1 3 3 1-3 1-1 3-1-3-3-1 3-1Z' },
  'strength-three': { light:'#edaa67', dark:'#79402d', glyph:'M5 19 3 12l3-2 3 4V5l3-1 1 8 2-7 3 1-1 8 3-5 2 2-4 9Z' },
  strength: { light:'#c6d1df', dark:'#435778', glyph:'M12 3 21 6v6c0 5-5 8-9 10-4-2-9-5-9-10V6ZM8 12l3 3 5-7' },
  'strength-ten': { light:'#e7b85d', dark:'#664622', glyph:'M2 19 9 5l4 7 3-5 6 12ZM6 11l3 2 3-3m2 4 2 2 3-2' },
  cardio: { light:'#f07989', dark:'#742d47', glyph:'M2 13h5l3-8 4 15 3-9h5M4 7l3-3m12 15 3-3' },
  'cardio-seven': { light:'#65c9e6', dark:'#245481', glyph:'M2 8h13c6 0 6-6 2-6-2 0-3 1-3 3M3 12h17c4 0 4 6 0 6-2 0-3-1-3-3M5 17h6c4 0 4 5 0 5' },
  mobility: { light:'#92ce75', dark:'#315c39', glyph:'M4 20C3 8 10 4 21 3c0 11-5 18-17 17ZM4 20 17 7M9 15l-1-5m5 1 5 1' },
  'mobility-seven': { light:'#ee98bf', dark:'#72365c', glyph:'M12 19C5 20 2 15 2 10c5 0 8 3 10 7 2-4 5-7 10-7 0 5-3 10-10 9ZM12 16C7 12 8 7 12 3c4 4 5 9 0 13Z' },
  'recovery-three': { light:'#6ecbc0', dark:'#245b65', glyph:'M2 7c4-4 6 4 10 0s6 4 10 0M2 12c4-4 6 4 10 0s6 4 10 0M2 17c4-4 6 4 10 0s6 4 10 0' },
  'recovery-seven': { light:'#94ace9', dark:'#354c80', glyph:'M12 8v13m-8-9c0 7 5 9 8 9s8-2 8-9m-8-9a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM3 15l1-4 4 2m13 2-1-4-4 2' },
  rhythm: { light:'#f29250', dark:'#823f25', glyph:'M12 2c2 6-3 7 1 10 2-2 4-4 5-6 5 8 3 15-6 16C3 21 1 14 7 8c-1 5 2 7 3 7-1-6 3-8 2-13Z' },
  week: { light:'#e6bd69', dark:'#72522c', glyph:'M4 6h16v15H4ZM4 10h16M8 3v6m8-6v6m-9 5 3 3 6-5' },
  'streak-fourteen': { light:'#b59aef', dark:'#483a7d', glyph:'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10ZM3 17C0 12 20 1 22 6s-18 18-21 13M17 3l1 2 3 1' },
  'days-ten': { light:'#80c8a7', dark:'#2a5b49', glyph:'M12 22S4 13 4 9a8 8 0 1 1 16 0c0 4-8 13-8 13ZM12 6a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z' },
  'days-twenty-five': { light:'#e1ad68', dark:'#755033', glyph:'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20ZM16 7l-3 7-5 3 3-7Z' },
  'days-fifty': { light:'#f2b950', dark:'#80522c', glyph:'M4 17h16M7 17a5 5 0 0 1 10 0M12 3v5M4 8l4 4m12-4-4 4M2 21h20' },
  'days-hundred': { light:'#e6c36c', dark:'#68512c', glyph:'M3 8l5 4 4-8 4 8 5-4-2 11H5ZM5 22h14' },
  journal: { light:'#8eafe9', dark:'#384f81', glyph:'M12 6c-3-3-7-3-10-2v14c4-1 7-1 10 2 3-3 6-3 10-2V4c-3-1-7-1-10 2Zm0 0v14M5 8l4 1m6 0 4-1' },
  'journal-ten': { light:'#c2a4e9', dark:'#57407c', glyph:'M6 3h13v15H7c-5 0-5 5 0 5h12v-5M6 3c-3 0-3 4 0 4v12M9 7h7m-7 4h7m-7 4h5' },
  'moves-twelve': { light:'#72c6bb', dark:'#315b67', glyph:'M2 6l6-3 8 3 6-3v15l-6 3-8-3-6 3ZM8 3v15m8-12v15M4 11l3-2m11 3 3-2' },
  'level-five': { light:'#e9a0d4', dark:'#733d78', glyph:'M12 2l3 6 7 1-5 5 1 8-6-4-6 4 1-8-5-5 7-1Z M12 8v7m-3-4 3 4 3-4' },
}
const frames = [
  'M48 5 83 16 86 46 72 70 48 88 24 70 10 46 13 16Z',
  'M48 5 80 20 89 48 70 76 48 89 26 76 7 48 16 20Z',
  'M48 5 79 17 90 41 79 69 48 88 17 69 6 41 17 17Z',
  'M48 5 77 13 89 34 85 62 67 80 48 89 29 80 11 62 7 34 19 13Z',
]
export function BadgeArt({ id, unlocked }: { id: string; unlocked: boolean }) {
  if (!unlocked) return <span className="badge-art badge-locked" aria-hidden="true">
    <svg viewBox="0 0 96 96" className="badge-frame">
      <path d={frames[0]} fill="var(--surface-raised)" stroke="var(--control-stroke)" strokeWidth="2.5" strokeLinejoin="round"/>
    </svg>
    <LockKeyhole className="badge-lock-icon" size={24}/>
  </span>
  const design = designs[id] ?? designs.first!
  const index = Math.max(0, Object.keys(designs).indexOf(id))
  return <span className="badge-art" aria-hidden="true">
    <svg viewBox="0 0 96 96" className="badge-frame">
      <path d={frames[index % frames.length]} fill={design.dark} stroke={design.light} strokeWidth="3" strokeLinejoin="round"/>
      <path d={frames[index % frames.length]} transform="translate(48 48) scale(.81) translate(-48 -48)" fill="none" stroke={design.light} strokeWidth="1.5" opacity=".75"/>
      <circle cx="48" cy="46" r={23 + index % 3} fill={design.dark} stroke={design.light} strokeWidth="1.5"/>
      <path className="badge-highlight" d="M26 23 48 15 69 23M33 36Q48 24 63 36"
        fill="none" stroke={design.light} strokeWidth="2.2" strokeLinecap="round"/>
      <path d="m44 14 4-4 4 4-4 4Z M44 77l4-4 4 4-4 4Z" fill={design.light}/>
      <circle cx="19" cy="44" r="2" fill={design.light}/><circle cx="77" cy="44" r="2" fill={design.light}/>
      <path d={design.glyph} transform="translate(30 28) scale(1.5)" fill="none" stroke={design.light} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  </span>
}
