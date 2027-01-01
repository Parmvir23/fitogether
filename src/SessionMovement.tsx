import { ChevronRight, Dumbbell } from 'lucide-react'
import { MovementIllustration } from './MovementIllustration'
import { exerciseFrames } from './exerciseMedia'
import './session-movement.css'

export function SessionMovement({ id, name, prescription, onOpen }: {
  id: string; name: string; prescription: string; onOpen: () => void
}) {
  return <button className="session-movement" type="button" onClick={onOpen} aria-label={`Open guide for ${name}, ${prescription}`}>
    <span className="session-movement-art" aria-hidden="true">
      {exerciseFrames(id).length ? <MovementIllustration id={id} name={name} compact/> : <Dumbbell size={21}/>}
    </span>
    <span className="session-movement-copy"><strong>{name}</strong><small>{prescription}</small></span>
    <ChevronRight size={19} aria-hidden="true"/>
  </button>
}
