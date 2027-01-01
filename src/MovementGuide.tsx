import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { catalogById, type CatalogItem } from './catalog'
import type { Exercise } from './domain'
import { ExerciseDemo } from './ExerciseDemo'
import { MovementIllustration } from './MovementIllustration'

export function MovementGuide({ exercise, onClose }: { exercise: Exercise | CatalogItem; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const item = catalogById.get(exercise.id)
  const local = 'local' in exercise ? exercise.local : exercise
  const details = local?.details
  useEffect(()=>{
    const element = dialog.current
    if (!element) return
    const previous = document.activeElement as HTMLElement | null
    if (element.showModal) element.showModal()
    else element.open = true
    return ()=>{ element.close?.(); previous?.focus() }
  },[])
  if (!item) return null
  const names = (ids:string[]) => ids.map(id=>catalogById.get(id)?.name).filter(Boolean).join(', ')
  const clip = item.demonstration
  return <dialog className="demo-modal catalog-dialog" ref={dialog} aria-labelledby="demo-title"
    onCancel={onClose} onClick={event=>{
      if(event.target!==event.currentTarget) return
      const box=event.currentTarget.getBoundingClientRect()
      if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom) onClose()
    }}>
    <header className="demo-header"><div><span className="eyebrow">{item.eligible?'Fitogether workout guide':'Library only'} · {item.category}</span><h2 id="demo-title">{item.name}</h2></div>
      <button className="icon-button" onClick={onClose} aria-label="Close movement guide"><X size={19}/></button>
    </header>
    <div className="catalog-facts">{[...item.equipment,item.difficulty,item.movementPattern,item.impact === 'none' ? 'No impact' : item.impact && item.impact + ' impact',item.unilateral === null ? null : item.unilateral ? "Unilateral" : "Bilateral"].filter(Boolean).map((v,i)=><span key={i}>{v}</span>)}</div>
    <MovementIllustration id={item.id} name={item.name} eager/>
    {item.art && <small>AI-generated illustration. Equipment and grip can vary between frames.</small>}
    {clip && <ExerciseDemo exercise={{name:item.name, demonstration:clip, cue:local?.cue ?? 'The interactive demonstration is unavailable. See the static positions above.'}}/>}
    <p><strong>Primary muscles</strong> · {item.primary.join(', ')}</p>
    {!!item.secondary.length && <p><strong>Secondary muscles</strong> · {item.secondary.join(', ')}</p>}
    {(details || item.steps) && <h3>How to do it</h3>}
    {local && details ? <>
      <ol className="catalog-steps">{details.steps.map((step,i)=><li key={i}>{step}</li>)}</ol>
      <p>{details.breathing}</p>
      {item.eligible && <p><strong>{local === item.local ? 'Example set' : 'Your set'}</strong> · {local.prescription} · {local.equipment}</p>}
      <div className="demo-adapt"><div><strong>Easier</strong><span>{local.easier}</span></div><div><strong>Progress</strong><span>{local.harder}</span></div></div>
      <details className="guide-details"><summary>Technique, safety and references</summary>
        <p>{details.mistakes.join(' ')}</p><p>{details.jointConsiderations} {details.safety}</p><p>{details.rest}</p>
        {!!details.prerequisites.length && <p>Prerequisites · {names(details.prerequisites)}</p>}
        {!!details.regressions.length && <p>Related easier options · {names(details.regressions)}</p>}
        {!!details.progressions.length && <p>Related progressions · {names(details.progressions)}</p>}
        {details.evidence.map(url=><p key={url}><a href={url} target="_blank" rel="noreferrer">Read source ↗</a></p>)}
      </details>
    </> : item.steps ? <ol className="catalog-steps">{item.steps.map(step=><li key={step}>{step}</li>)}</ol>
      : <p>No reviewed written instructions are available for this variation.</p>}
    <small>{[item.art && 'Open Exercise Illustrations', clip && 'TalktoFit 3D',
      !item.art && !clip && 'Fitogether stills from TalktoFit', (local || item.steps) && 'Fitogether guidance',
      !item.eligible && 'Outside generated workouts'].filter(Boolean).join(' · ')}</small>
  </dialog>
}
