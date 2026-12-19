import { useState } from 'react'
import { ArrowLeft, ArrowRight, Check, ChevronRight, Eye, LayoutGrid, Play, X } from 'lucide-react'
import type { Exercise, FamilyMember, PerformanceEntry, WorkoutLog, WorkoutPlan } from './domain'
import { exerciseDemo } from './exerciseMedia'
import { alternativesFor, type TrainingPreferences } from './training'
import type { MobilityType } from './mobility'
import { ExerciseLogFields } from './ExerciseLogFields'
import { hasIllustration, MovementIllustration } from './MovementIllustration'
import { ExerciseActions } from './ExerciseActions'

export function MovementOverview({ exercises, view, onSelect, checked = [] }: {
  exercises: Exercise[]; view: 'cards' | 'list'; onSelect: (index: number) => void; checked?: string[]
}) {
  return <div className={`movement-overview ${view}`}>{exercises.map((exercise, index) => {
    const done = checked.includes(exercise.id)
    return <button type="button" className="movement-tile" key={exercise.id} onClick={() => onSelect(index)}>
      {hasIllustration(exercise.id) ? <MovementIllustration id={exercise.id} name={exercise.name}/> : exercise.demoUrl ? <span className="reference-art">Guide</span> : <img src={exerciseDemo(exercise).start} alt="" loading="lazy"/>}
      <span className="movement-tile-copy"><small>{done ? 'COMPLETED' : `MOVEMENT ${index + 1}`}</small>
        <strong>{exercise.name}</strong><span>{exercise.prescription}</span></span>
      {done ? <Check size={17}/> : <ChevronRight size={17}/>}
    </button>
  })}</div>
}

export function WorkoutSession({ plan, member, checked, setChecked, rpe, setRpe, discomfort, setDiscomfort,
  onClose, onFinish, onExerciseOpen, prefs, stage, onSwap, performance, onPerformance, history, onSavePreferences, onSkip, onMobility }: {
  plan: WorkoutPlan; member: FamilyMember; checked: string[]; setChecked: (items: string[]) => void
  rpe: number; setRpe: (v: number) => void; discomfort: boolean; setDiscomfort: (v: boolean) => void
  onClose: () => void; onFinish: () => Promise<void>; onExerciseOpen: (exercise: Exercise) => void
  prefs: TrainingPreferences; stage: number; onSwap: (id: string, exercise: Exercise) => void
  onSavePreferences: (p: TrainingPreferences) => Promise<void>; onSkip: (id: string) => void; onMobility: (type: MobilityType) => void
  performance: PerformanceEntry[]; onPerformance: (entry: PerformanceEntry) => void; history: WorkoutLog[]
}) {
  const firstPending = () => plan.exercises.findIndex(e => !checked.includes(e.id))
  const [step, setStep] = useState(() => Math.max(0, firstPending()))
  const [phase, setPhase] = useState<'ready' | 'active' | 'overview' | 'summary'>(() => firstPending() < 0 ? 'summary' : 'ready')
  const [completedName, setCompletedName] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const exercise = plan.exercises[step]
  const total = plan.exercises.length
  const demo = exercise ? exerciseDemo(exercise) : null
  const alternatives = exercise ? alternativesFor(exercise, prefs, stage, plan.exercises.map(e => e.id), history) : []
  const previous = exercise ? [...history].reverse().flatMap(log => log.performance ?? []).find(e => e.exerciseId === exercise.id) : undefined
  const selectStep = (index: number) => { setStep(index); setPhase('ready'); setCompletedName('') }
  const complete = () => {
    if (!exercise) return
    const next = [...new Set([...checked, exercise.id])]
    setChecked(next); setCompletedName(exercise.name)
    const pending = plan.exercises.findIndex(e => !next.includes(e.id))
    if (pending < 0) setPhase('summary')
    else { setStep(pending); setPhase('ready') }
  }
  const skipCurrent = () => {
    if (!exercise) return
    if (total <= 1) { onClose(); return }
    const remaining = plan.exercises.filter(e => e.id !== exercise.id)
    const pending = remaining.findIndex(e => !checked.includes(e.id))
    onSkip(exercise.id); setStep(Math.max(0, pending)); setPhase(pending < 0 ? 'summary' : 'ready')
  }
  const finish = async () => {
    if (saving || checked.length !== total) return
    setSaving(true); setSaveError('')
    try { await onFinish() }
    catch { setSaveError('Could not save this workout. Please try again.') }
    finally { setSaving(false) }
  }
  return <div className="session-backdrop" role="presentation">
    <section className="guided-session" role="dialog" aria-modal="true" aria-labelledby="session-title">
      <header className="guided-header">
        <div><span className="eyebrow">{member.name} · WORKOUT</span><h2 id="session-title">{plan.title}</h2></div>
        <button className="session-exit" onClick={onClose} aria-label="Save progress and exit" title="Save progress and exit"><X size={18}/><span>Save &amp; exit</span></button>
      </header>
      <div className="guided-progress">
        <div><strong>{checked.length} of {total} completed</strong><span>{Math.round(checked.length / total * 100)}%</span></div>
        <div className="guided-track" role="progressbar" aria-label="Workout completion" aria-valuemin={0} aria-valuemax={total} aria-valuenow={checked.length}><i style={{ width: `${checked.length / total * 100}%` }}/></div>
      </div>
      <div className="guided-content" key={`${step}-${phase}`}>
        {completedName && <div className="completed-callout" role="status"><Check size={17}/> Completed {completedName}</div>}
        {phase === 'overview' ? <>
          <div className="guided-heading"><span className="eyebrow">SESSION MAP</span><h3>All movements</h3></div>
          <MovementOverview exercises={plan.exercises} view={prefs.workoutView} checked={checked} onSelect={selectStep}/>
        </> : phase === 'summary' ? <>
          <div className="guided-heading"><span className="summary-check"><Check size={28}/></span><span className="eyebrow">MOVEMENTS COMPLETE</span><h3>Finish your quest</h3><p>Record how the session felt to save your progress.</p></div>
          {saveError && <p role="alert" className="appearance-error">{saveError}</p>}
          <div className="session-feedback guided-feedback">
            <label htmlFor="guided-effort">How did it feel? <strong>{rpe}/10</strong></label>
            <input id="guided-effort" type="range" min="1" max="10" value={rpe} onChange={e => setRpe(Number(e.target.value))}/>
            <span className="range-labels"><span>Easy</span><span>Challenging</span></span>
            <label className="discomfort-check"><input type="checkbox" checked={discomfort} onChange={e => setDiscomfort(e.target.checked)}/> I noticed pain or discomfort</label>
            {discomfort && <p className="discomfort-hint">Stop painful movements. Your next stage will hold or decrease.</p>}
          </div>
          <button className="subtle-link" disabled={saving} onClick={async () => {
            setSaving(true); setSaveError('')
            try { await onFinish(); onMobility('evening') }
            catch { setSaveError('Could not save this workout. Please try again.') }
            finally { setSaving(false) }
          }}>Save and open Evening Unwind</button>
        </> : exercise && demo && <>
          <div className="guided-heading"><span className="eyebrow">MOVEMENT {step + 1} OF {total} · {phase === 'active' ? 'IN PROGRESS' : 'UP NEXT'}</span>
            <h3>{exercise.name}</h3><p>{exercise.focus}</p></div>
          {hasIllustration(exercise.id) ? <button className="guided-demo" onClick={() => onExerciseOpen(exercise)}><MovementIllustration id={exercise.id} name={exercise.name}/></button> : exercise.demoUrl ? <a className="secondary-button" href={exercise.demoUrl} target="_blank" rel="noreferrer">Open demonstration ↗</a> : <button className="guided-demo" onClick={() => onExerciseOpen(exercise)} aria-label={`Enlarge demonstration for ${exercise.name}`}>
            <span className="guided-frames">
              {[demo.start, ...(demo.middle ? [demo.middle] : []), ...(demo.end !== demo.start ? [demo.end] : [])].map((src, i) =>
                <span key={`${src}-${i}`}><img src={src} alt=""/><small>{demo.start === demo.end ? 'Position' : i === 0 ? 'Start' : i === (demo.middle ? 2 : 1) ? 'Finish' : 'Move'}</small></span>)}
            </span><span className="demo-enlarge"><Eye size={14}/> Enlarge</span>
          </button>}
          <div className="movement-instructions">{phase === 'ready' && plan.guidance && <p>{plan.guidance}</p>}<strong>{exercise.prescription} <span>· {exercise.duration}</span></strong>
            <p>{exercise.cue}</p><p className="easier-cue">Easier option: {exercise.easier}</p>
            {phase === 'ready' && step === 0 && <button className="subtle-link" onClick={() => onMobility('morning')}>Save and open Morning Reset</button>}
            {phase === 'ready' && alternatives.length > 0 && !checked.includes(exercise.id) && <label className="swap-control">Swap movement
              <select value="" onChange={e => { const next = alternatives.find(a => a.id === e.target.value); if (next) onSwap(exercise.id, next) }}>
                <option value="">Choose an alternative</option>{alternatives.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select></label>}
            {phase === 'ready' && !checked.includes(exercise.id) && <ExerciseActions key={exercise.id} exercise={exercise} prefs={prefs} logs={history}
              onSave={async value => { await onSavePreferences(value); if (value.exerciseRules[exercise.id]?.excluded) skipCurrent() }}
              onSkip={total > 1 ? skipCurrent : undefined}/>}
            {phase === 'active' && <label className="training-check"><input type="checkbox" checked={!!performance.find(p => p.exerciseId === exercise.id)?.controlled}
              onChange={e => onPerformance({ ...(performance.find(p => p.exerciseId === exercise.id) ?? { exerciseId: exercise.id, unit: exercise.trackingUnit ?? 'reps', weightUnit: 'lb' }), controlled: e.target.checked })}/> I performed this with control</label>}
            {phase === 'active' && <label className="training-check"><input type="checkbox" checked={!!performance.find(p => p.exerciseId === exercise.id)?.comfortable}
              onChange={e => onPerformance({ ...(performance.find(p => p.exerciseId === exercise.id) ?? { exerciseId: exercise.id, unit: exercise.trackingUnit ?? 'reps', weightUnit: 'lb' }), comfortable: e.target.checked })}/> This movement felt comfortable</label>}
            {phase === 'active' && <ExerciseLogFields exercise={exercise} entry={performance.find(e => e.exerciseId === exercise.id)} previous={previous} onChange={onPerformance}/>}
          </div>
        </>}
      </div>
      <footer className="guided-footer">
        {phase === 'summary' ? <>
          <button className="secondary-button" onClick={() => setPhase('overview')}><LayoutGrid size={16}/> Review</button>
          <button className="primary-button" disabled={saving} onClick={() => void finish()}><Check size={17}/> {saving ? 'Saving…' : 'Finish & save quest'}</button>
        </> : phase === 'overview' ?
          <button className="primary-button" onClick={() => { const pending = firstPending(); if (pending < 0) setPhase('summary'); else selectStep(pending) }}>Return to session <ArrowRight size={17}/></button>
        : <>
          <button className="secondary-button" onClick={() => { setPhase('overview'); setCompletedName('') }}><LayoutGrid size={16}/> All moves</button>
          {phase === 'active' ? <button className="primary-button" onClick={complete}><Check size={17}/> Complete movement</button>
          : checked.includes(exercise?.id ?? '') ? <button className="primary-button" onClick={() => { const pending = firstPending(); if (pending < 0) setPhase('summary'); else selectStep(pending) }}>Continue <ArrowRight size={17}/></button>
          : <button className="primary-button" onClick={() => { setCompletedName(''); setPhase('active') }}><Play size={16}/> Start movement</button>}
        </>}
      </footer>
      {phase === 'active' && <button className="guided-back" onClick={() => setPhase('ready')}><ArrowLeft size={14}/> Back to instructions</button>}
    </section>
  </div>
}
