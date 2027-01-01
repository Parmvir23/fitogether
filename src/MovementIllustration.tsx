import { useState } from 'react'
import { exerciseFrames } from './exerciseMedia'

function MovementFrame({ src, name, eager }: { src: string; name: string; eager: boolean }) {
  const [failed, setFailed] = useState(false)
  return failed ? <span className="pose-missing">Illustration unavailable</span> :
    <img src={src} alt={name} loading={eager ? 'eager' : 'lazy'} decoding="async" onError={() => setFailed(true)}/>
}

export function MovementIllustration({ id, name, compact = false, eager = false }: {
  id: string; name: string; compact?: boolean; eager?: boolean
}) {
  const frames = exerciseFrames(id)
  const images = compact ? frames.slice(-1) : frames
  if (!images.length) return <span className="pose-pair pose-missing">No illustration available. See the movement guide.</span>
  return <span className="pose-pair">
    {images.map((src, i) => {
      const position = frames.length === 1 || compact ? 'position' : i === 0 ? 'start position' : i === frames.length - 1 ? 'finish position' : 'mid-movement position'
      return <span key={src}>
        <MovementFrame src={src} name={`${name}: ${position}`} eager={eager}/>
        {!compact && <small>{frames.length === 1 ? 'Position' : i === 0 ? 'Start' : i === frames.length - 1 ? 'Finish' : 'Move'}</small>}
      </span>
    })}
  </span>
}
