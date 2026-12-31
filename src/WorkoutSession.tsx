import { useEffect, useRef, useState } from 'react'
import { Check, X } from 'lucide-react'
import type { Exercise, WorkoutLog } from './domain'
import { alternativesFor, permitted, type TrainingPreferences } from './training'
import type { MobilityType } from './mobility'
import { playWorkoutCue, prepareWorkoutCues } from './workoutCues'
import { ExerciseLogFields } from './ExerciseLogFields'
import { MovementIllustration } from './MovementIllustration'
import { ExerciseActions } from './ExerciseActions'
import { canFinish, completedSets, describeSet, previousComparable, type MovementResult, type WorkoutDraft, type RestState } from './workoutPerformance'
import './workout-logging.css'

export function WorkoutSession({ draft, onChange, onClose, onFinish, onExerciseOpen, prefs, onSwap, history, onSavePreferences, onMobility, storageError }: {
  draft: WorkoutDraft; onChange: (draft: WorkoutDraft) => void; onClose: () => void
  onFinish: () => Promise<void>; onExerciseOpen: (exercise: Exercise) => void
  prefs: TrainingPreferences; onSwap: (index: number, exercise: Exercise) => void
  onSavePreferences: (prefs: TrainingPreferences) => Promise<void>; onMobility: (type: MobilityType) => void
  history: WorkoutLog[]; storageError?: boolean
}) {
  const {execution,position,rest} = draft
  const {plan,movements} = execution
  const movement = movements[position]
  const exercise = movement?.exercise
  const dialog = useRef<HTMLElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const [saving,setSaving] = useState(false)
  const saveLock = useRef(false)
  const [error,setError] = useState('')
  const [swap,setSwap] = useState('')
  const [now,setNow] = useState(Date.now)
  useEffect(() => { heading.current?.focus() },[position,exercise?.id])
  useEffect(() => {
    if (!rest?.deadline) return
    const deadline = rest.deadline
    const alreadyExpired = deadline <= Date.now()
    const timer = window.setInterval(() => {
      setNow(Date.now())
      if (Date.now() >= deadline) { window.clearInterval(timer); if (!alreadyExpired) playWorkoutCue('timer') }
    },200)
    return () => window.clearInterval(timer)
  },[rest?.deadline])

  const moveTo = (index: number) => { setSwap(''); setError(''); onChange({...draft,position:index}) }
  const updateMovement = (next: MovementResult, destination = position) => onChange({
    ...draft,position:destination,execution:{...execution,movements:movements.map((item,index) => index === position ? next : item)},
  })
  const resolve = () => {
    if (!movement) return
    const next = movements.findIndex((item,index) => index !== position && !item.resolved)
    updateMovement({...movement,resolved:true,sets:movement.sets.map(set => set.status === 'pending' ? {...set,status:'skipped'} : set)},next < 0 ? movements.length : next)
  }
  const finish = async (evening = false) => {
    if (saveLock.current || !canFinish(execution)) return
    saveLock.current = true; setSaving(true); setError('')
    prepareWorkoutCues()
    try { await onFinish(); playWorkoutCue('completed'); if (evening) onMobility('evening') }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not save this workout. Try again.') }
    finally { saveLock.current = false; setSaving(false) }
  }
  const covered = movements.filter(item => item.resolved).length
  const previous = movement ? previousComparable(history,movement) : undefined
  const priorSummary = !previous && exercise ? [...history].reverse().flatMap(log => log.performance ?? [])
    .find(entry => entry.exerciseId === exercise.id) : undefined
  const compatible = exercise ? permitted(exercise,prefs,history) : false
  const alternatives = exercise && movement && !movement.resolved && !movement.sets.some(set => set.status === 'completed' || set.status === 'removed' && set.amount !== undefined || !!set.sensation)
    ? alternativesFor(exercise,prefs,movements.map(item => item.exercise.id),history) : []
  const seconds = rest?.deadline ? Math.max(0,Math.ceil((rest.deadline - now)/1000)) : rest?.seconds
  const applyRest = (value: RestState, next?: MovementResult) => {
    setNow(Date.now())
    onChange({...draft, rest:value, execution:next ? {...execution,movements:movements.map((item,index) => index === position ? next : item)} : execution})
  }
  return <div className="session-backdrop" role="presentation">
    <section ref={dialog} className="guided-session workout-logger" role="dialog" aria-modal="true" aria-labelledby="session-title"
      onKeyDown={event => {
        if (event.key === 'Escape' && !saving) { onClose(); return }
        if (event.key !== 'Tab') return
        const nodes = [...(dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),summary') ?? [])]
          .filter(node => node.getClientRects().length)
        if (event.shiftKey && document.activeElement === nodes[0]) { event.preventDefault(); nodes[nodes.length-1]?.focus() }
        else if (!event.shiftKey && document.activeElement === nodes[nodes.length-1]) { event.preventDefault(); nodes[0]?.focus() }
      }}>
      <header className="guided-header"><h2 id="session-title">{plan.title}</h2>
        <button className="session-exit" disabled={saving} onClick={onClose} aria-label="Save progress and exit"><X size={18}/><span>Save &amp; exit</span></button>
      </header>
      <div className="guided-progress">
        <div><strong>{covered} of {movements.length} reviewed</strong></div>
        <progress aria-label="Workout completion" value={covered} max={movements.length}/>
      </div>
      <div className="guided-content">
        <h3 ref={heading} tabIndex={-1}>{exercise?.name ?? 'Finish your quest'}</h3>
        {error && <p role="alert" className="appearance-error">{error}</p>}
        {storageError && <p role="alert">Draft storage is unavailable. Keep this session open until you save the workout.</p>}
        {movement && exercise ? <>
          <div className="logging-target">
            <button className="logging-thumbnail" aria-label={`Open guide for ${exercise.name}`} onClick={() => onExerciseOpen(exercise)}>
              <MovementIllustration id={exercise.id} name={exercise.name} compact/>
            </button>
            <div><strong>{exercise.prescription}</strong><p>{exercise.equipment} · {exercise.duration}</p>
              <p>{exercise.progressionTarget?.load && <p>Target load: {exercise.progressionTarget.load.value} {exercise.progressionTarget.load.unit} per implement.</p>}
              {exercise.progressionTarget?.band && <p>Target band: {exercise.progressionTarget.band}.</p>}
              {exercise.progressionTarget?.technique && <p>{exercise.progressionTarget.technique}</p>}
              {exercise.loadGuide ?? 'Use a controlled effort and stop before form breaks down.'}</p>
              <button className="subtle-link" onClick={() => onExerciseOpen(exercise)}>{exercise.demonstration ? 'Guide & 3D demo' : 'Exercise guide'}</button>
            </div>
          </div>
          {previous && <details className="set-feedback"><summary>Previous session · {describeSet(previous.sets[0]!,movement.target)}</summary>
            <p>{new Date(previous.date).toLocaleDateString()}</p>
            <ul>{previous.sets.map(set => <li key={set.slot}>Set {set.slot} · {describeSet(set,movement.target)}</li>)}</ul>
          </details>}
          {priorSummary && <p>Previous exercise summary · {priorSummary.sets ?? '—'} sets × {priorSummary.amount ?? '—'} {priorSummary.unit}
            {priorSummary.weight !== undefined ? ` · ${priorSummary.weight} ${priorSummary.weightUnit}` : ''}</p>}
          {!compatible && <p role="status">This move no longer matches your profile. Review the work already logged or skip the remaining sets.</p>}
          <fieldset className="logging-fieldset" disabled={saving || !compatible}>
            <ExerciseLogFields key={exercise.id} movement={movement} onChange={next => updateMovement(next)}
              onRest={next => {
                prepareWorkoutCues()
                const duration = movement.target.restSeconds ?? 60
                applyRest({seconds:duration,deadline:Date.now()+duration*1000},next)
              }}/>
          </fieldset>
          <details className="set-feedback"><summary>Movement options</summary>
            <p>{exercise.cue}</p>
            {position === 0 && <button className="subtle-link" onClick={() => onMobility('morning')}>Save and open Morning Reset</button>}
            {!!alternatives.length && <label>Substitute movement<select value={swap} onChange={event => setSwap(event.target.value)}>
              <option value="">Choose a reviewed alternative</option>{alternatives.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select></label>}
            {swap && <button className="secondary-button" onClick={() => {const next = alternatives.find(item => item.id === swap); if (next) onSwap(position,next); setSwap('')}}>Confirm substitution</button>}
            <ExerciseActions exercise={exercise} prefs={prefs} logs={history} onSave={onSavePreferences}/>
          </details>
        </> : <>
          <p>{movements.reduce((sum,item) => sum + completedSets(item).length,0)} sets completed. Your next training review uses these results and any feedback you choose to record.</p>
          <div className="set-inputs">
            <label>Session effort (optional)<select disabled={saving} value={draft.rpe ?? ''} onChange={event => onChange({...draft,rpe:event.target.value ? Number(event.target.value) : undefined})}>
              <option value="">Unreported</option>{Array.from({length:10},(_,i) => <option key={i}>{i+1}</option>)}
            </select></label>
            <label>Session sensation (optional)<select disabled={saving} value={execution.sensation ?? ''} onChange={event => onChange({...draft,execution:{...execution,sensation:(event.target.value || undefined) as typeof execution.sensation}})}>
              <option value="">Unreported</option><option value="none">No pain or discomfort</option><option value="discomfort">Discomfort</option><option value="pain">Pain</option>
            </select></label>
          </div>
          {!canFinish(execution) && <p>Complete at least one set and review all movements to save this workout.</p>}
          <button className="subtle-link" disabled={saving || !canFinish(execution)} onClick={() => void finish(true)}>Save and open Evening Unwind</button>
        </>}
        <details className="set-feedback"><summary>All movements</summary>
          <ol className={`logging-movement-list ${prefs.workoutView}`}>{movements.map((item,index) => <li key={item.original.id}><button className="subtle-link" disabled={saving} onClick={() => moveTo(index)}>
            {item.exercise.name} · {item.resolved ? (completedSets(item).length ? 'Reviewed' : 'Skipped') : 'Open'}
          </button></li>)}</ol>
          <button className="subtle-link" disabled={saving} onClick={() => moveTo(movements.length)}>Session summary</button>
        </details>
      </div>
      {seconds !== undefined && seconds > 0 && <div className="logging-rest">
        <span role="timer" aria-label="Rest time remaining">Rest {Math.floor(seconds/60)}:{String(seconds%60).padStart(2,'0')}</span>
        <button className="secondary-button" disabled={saving} onClick={() => applyRest(rest?.deadline ? {seconds} : {seconds,deadline:Date.now()+seconds*1000})}>{rest?.deadline ? 'Pause rest' : 'Resume rest'}</button>
        <button className="subtle-link" disabled={saving} onClick={() => onChange({...draft,rest:undefined})}>End rest</button>
      </div>}
      {seconds === 0 && <p className="logging-rest" role="status">Rest is complete.</p>}
      <footer className="guided-footer">
        {movement ? <>
          <button className="secondary-button" onClick={() => moveTo(position > 0 ? position-1 : movements.length)}>{position > 0 ? 'Previous' : 'Summary'}</button>
          <button className="primary-button" onClick={resolve}>{movement.sets.some(set => set.status === 'pending') ? (completedSets(movement).length ? 'Skip remaining & continue' : 'Skip movement') : 'Next movement'}</button>
        </> : <button className="primary-button" disabled={saving || !canFinish(execution)} onClick={() => void finish()}><Check size={17}/>{saving ? 'Saving…' : 'Finish & save quest'}</button>}
      </footer>
    </section>
  </div>
}
