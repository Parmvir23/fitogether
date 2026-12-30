import { exerciseFrames } from './exerciseMedia'

export function MovementIllustration({ id, name, compact = false }: { id: string; name: string; compact?: boolean }) {
  const frames = exerciseFrames(id)
  const images = compact ? frames.slice(-1) : frames
  return <span className="pose-pair" role="img" aria-label={name + ' illustrated positions'}>
    {images.map((src, i) => <span key={src}>
      <img src={src} alt="" loading="lazy" decoding="async"/>
      {!compact && <small>{frames.length === 1 ? 'Position' : i === 0 ? 'Start' : i === frames.length - 1 ? 'Finish' : 'Move'}</small>}
    </span>)}
  </span>
}
