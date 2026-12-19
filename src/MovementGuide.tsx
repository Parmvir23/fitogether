import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import type { Exercise } from './domain'
import { exerciseDemo } from './exerciseMedia'
import { hasIllustration, MovementIllustration } from './MovementIllustration'
import { exerciseLibrary } from './training'

export function MovementGuide({ exercise, onClose }: { exercise: Exercise; onClose: () => void }) {
  const dialog = useRef<HTMLElement>(null)
  const close = useRef<HTMLButtonElement>(null)
  const demo = exerciseDemo(exercise)
  const single = demo.start === demo.end
  const details = exercise.details
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    close.current?.focus()
    const handle = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
      if (event.key !== 'Tab') return
      const nodes = dialog.current?.querySelectorAll<HTMLElement>('button, a[href], summary, input, select, [tabindex="0"]')
      if (!nodes?.length) return
      const first = nodes[0]!, last = nodes[nodes.length - 1]!
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
    }
    window.addEventListener('keydown', handle)
    return () => { window.removeEventListener('keydown', handle); previous?.focus() }
  }, [onClose])
  const names = (ids: string[]) => ids.map(id => exerciseLibrary.find(e => e.id === id)?.name).filter(Boolean).join(', ')
  return <div className="modal-backdrop demo-backdrop" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
    <section ref={dialog} className="demo-modal" role="dialog" aria-modal="true" aria-labelledby="demo-title">
      <header className="demo-header"><div><span className="eyebrow">MOVEMENT GUIDE · {details?.difficulty ?? exercise.focus}</span><h2 id="demo-title">{exercise.name}</h2></div>
        <button ref={close} className="icon-button" onClick={onClose} aria-label="Close movement guide"><X size={19}/></button></header>
      {hasIllustration(exercise.id) ? <MovementIllustration id={exercise.id} name={exercise.name}/>
        : exercise.demoUrl ? <a className="primary-button" href={exercise.demoUrl} target="_blank" rel="noreferrer">Open demonstration ↗</a>
        : <div className={`demo-stage ${single ? 'single-demo' : demo.middle ? 'triple-demo' : ''}`}>
          <figure><img src={demo.start} alt={exercise.name + ': starting position'}/><figcaption><b>1</b> {single ? 'Position' : 'Set up'}</figcaption></figure>
          {!single && <>{demo.middle && <><span className="demo-arrow" aria-hidden="true">→</span><figure><img src={demo.middle} alt={exercise.name + ': middle position'}/><figcaption><b>2</b> Move</figcaption></figure></>}
            <span className="demo-arrow" aria-hidden="true">→</span><figure><img src={demo.end} alt={exercise.name + ': movement position'}/><figcaption><b>{demo.middle ? 3 : 2}</b> Move with control</figcaption></figure></>}
        </div>}
      <div className="demo-instructions"><div><span className="eyebrow">HOW TO DO IT</span><ol>{(details?.steps ?? [exercise.cue]).map(s => <li key={s}>{s}</li>)}</ol><p>{details?.breathing}</p></div>
        <div className="demo-dose"><span className="eyebrow">YOUR SET</span><strong>{exercise.prescription}</strong><small>{exercise.equipment}</small></div></div>
      <div className="demo-adapt"><div><strong>Easier</strong><span>{exercise.easier}</span></div><div><strong>Progress</strong><span>{exercise.harder}</span></div></div>
      <details className="guide-details"><summary>Technique, safety and references</summary>
        <p><strong>Common mistakes:</strong> {details?.mistakes.join(' ')}</p>
        <p>{details?.jointConsiderations} {details?.safety}</p><p>{details?.rest}</p>
        {!!details?.prerequisites.length && <p><strong>Prerequisites:</strong> {names(details.prerequisites)}</p>}
        {!!details?.regressions.length && <p><strong>Related easier options:</strong> {names(details.regressions)}</p>}
        {!!details?.progressions.length && <p><strong>Related progressions:</strong> {names(details.progressions)}</p>}
        {details?.evidence.map(url => <p key={url}><a href={url} target="_blank" rel="noreferrer">Read source ↗</a></p>)}
      </details>
    </section>
  </div>
}
