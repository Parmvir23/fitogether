import { playWorkoutCue, prepareWorkoutCues } from './workoutCues'
import { useEffect, useRef, useState } from 'react'
import { Activity, Check, Clock3, Footprints, Hand, Moon, MoveUpRight, Shield, Sun, Target } from 'lucide-react'
import type { WorkoutLog, WorkoutPlan } from './domain'
import {
  generateMobility, localDay, mobilityAlternatives, mobilityRoutines, movementModes, regionLabels, regionOptions,
  routineIds, stepLabel, type MobilityFeedback, type MobilityLog, type MobilityOptions, type MobilitySession,
  type MobilityStep, type MobilityType, type MovementMode, type Region, type Support,
} from './mobility'
import { availableEquipment, equipmentOptions, type Equipment, type TrainingPreferences } from './training'
import { MovementIllustration } from './MovementIllustration'
import { exerciseFrames } from './exerciseMedia'
import { ExerciseActions } from './ExerciseActions'
import { supabase } from './lib/supabase'
import './mobility-dashboard.css'

const routineIcons = { morning:Sun, evening:Moon, full:Activity, hips:MoveUpRight, spine:Activity, ankles:Footprints, wrists:Hand, core:Shield, balance:Target }
const feedbackOptions: MobilityFeedback[] = ['easy','comfortable','challenging']
const supports: Support[] = ['wall','chair','rail']
const supportNames: Record<Support,string> = { wall:'Wall', chair:'Sturdy chair', rail:'Stable rail' }

type Props = {
  initialType?: MobilityType; prefs: TrainingPreferences; logs: WorkoutLog[]; history: MobilityLog[]
  scheduled?: WorkoutPlan; initialTiming?: MobilityOptions['timing']; onComplete: (session: MobilitySession) => Promise<void>; onOpen: (id: string) => void
  onSavePreferences: (p: TrainingPreferences) => Promise<void>; onReturn?: () => void
}
export function MobilityPage({ prefs, logs, history, scheduled, initialTiming = 'standalone', onComplete, onOpen, onSavePreferences, onReturn, initialType = 'morning' }: Props) {
  const [type, setType] = useState(initialType)
  const [minutes, setMinutes] = useState<number>(mobilityRoutines[initialType].minutes)
  const [regions, setRegions] = useState<Region[]>()
  const [mode, setMode] = useState<MovementMode | ''>('')
  const [timing, setTiming] = useState<MobilityOptions['timing']>(initialTiming)
  const [removedEquipment, setRemovedEquipment] = useState<Equipment[]>([])
  const [support, setSupport] = useState<Support[]>(supports)
  const [session, setSession] = useState<MobilitySession | null>(null)
  const [message, setMessage] = useState('')
  const summary = useRef<HTMLHeadingElement>(null)
  const resumeFocus = useRef(false)
  const routine = mobilityRoutines[type]
  const equipment = availableEquipment(prefs)
  const options: MobilityOptions = {
    minutes, regions, mode:mode || undefined, timing, scheduled, history, support,
    equipment:equipment.filter(item => !removedEquipment.includes(item)),
  }
  const preview = generateMobility(type,options,prefs,logs)

  useEffect(() => {
    if (!session && resumeFocus.current) {
      summary.current?.focus()
      resumeFocus.current = false
    }
  },[session])

  const returnToPreview = () => { resumeFocus.current = true; setSession(null) }
  if (session) return <GuidedMobility session={session} options={options} prefs={prefs} logs={logs} onOpen={onOpen}
    onExit={returnToPreview} onSave={async completed => {
      await onComplete(completed)
      setMessage('Mobility session saved.')
      returnToPreview()
    }}/>

  const latest = [...history].sort((a,b) => b.completedAt.localeCompare(a.completedAt)).slice(0,12)
  const selectedRegions: readonly Region[] = regions ?? routine.regions
  return <div className="mobility-hub">
    <header className="welcome-row"><div><h1>Mobility<span>.</span></h1><p className="lead">Choose a routine for how you want to move today.</p></div>
      {onReturn && <button className="secondary-button" onClick={onReturn}>Return to workout</button>}
    </header>
    <div className="mobility-routine-grid" aria-label="Mobility routines">
      {routineIds.map(id => {
        const Icon = routineIcons[id]
        const done = history.some(entry => entry.type === id && entry.day === localDay())
        return <button type="button" key={id} className="mobility-routine-card" aria-pressed={type === id}
          aria-label={mobilityRoutines[id].name} aria-describedby={`mobility-description-${id}`}
          onClick={() => {
            setType(id); setMinutes(mobilityRoutines[id].minutes); setRegions(undefined); setMode(''); setMessage('')
            requestAnimationFrame(() => summary.current?.focus())
          }}>
          <Icon size={19} aria-hidden="true"/>
          <strong>{mobilityRoutines[id].name}</strong>
          <span id={`mobility-description-${id}`}>{mobilityRoutines[id].description}</span>
          {done && <small><Check size={13}/> Completed today</small>}
        </button>
      })}
    </div>
    <section className="settings-section mobility-detail" aria-labelledby="mobility-selection">
      <div className="mobility-detail-header">
        <div><h2 id="mobility-selection" ref={summary} tabIndex={-1}>{routine.name}</h2>
          <p className="mobility-estimate"><Clock3 size={15}/>{preview.minutes} min · {preview.steps.length} movements</p></div>
        <button className="primary-button" disabled={!preview.steps.length} onClick={() => { setMessage(''); setSession(preview) }}>Start session</button>
      </div>
      {type === 'evening' && <p>{preview.preparationSeconds ? 'This session starts with easy movement.' : 'If you’re cold, move easily before you start.'} Keep each stretch gentle.</p>}
      {scheduled?.kind === 'strength' && scheduled.exercises.length > 0 && <p>Today’s workout is {scheduled.title}. Choose “Before training” for dynamic preparation.</p>}
      {message && <p role="status">{message}</p>}
      {!preview.steps.length && <p role="status">No reviewed movements match these settings. Try clearing a filter or choosing another routine.</p>}
      {!!preview.uncovered.length && <p className="mobility-gap">No compatible movement for {preview.uncovered.map(region => regionLabels[region]).join(', ')} in this selection.</p>}
      <details className="mobility-customize"><summary>Customize session</summary>
        <div className="mobility-config">
          <label>Time available<select value={minutes} onChange={e => setMinutes(Number(e.target.value))}>
            {[...new Set([3,5,8,10,12,15,20,25,mobilityRoutines[type].minutes])].sort((a,b) => a-b).map(value => <option key={value} value={value}>{value} minutes</option>)}
          </select></label>
          <label>When<select value={timing} onChange={e => setTiming(e.target.value as MobilityOptions['timing'])}>
            <option value="standalone">Standalone</option><option value="before">Before training</option><option value="after">After training</option>
          </select></label>
          <label>Movement type<select value={mode} onChange={e => setMode(e.target.value as MovementMode | '')}>
            <option value="">All for this routine</option>
            {mobilityRoutines[type].modes.map(key => <option value={key} key={key}>{movementModes[key]}</option>)}
          </select></label>
        </div>
        <fieldset><legend>Target regions</legend><div className="mobility-filters">
          {regionOptions.map(region => <label key={region}>
            <input type="checkbox" checked={selectedRegions.includes(region)} onChange={e => {
              setRegions(e.target.checked ? [...selectedRegions,region] : selectedRegions.filter(value => value !== region))
            }}/>{regionLabels[region]}
          </label>)}
        </div><button className="subtle-link" onClick={() => setRegions(undefined)}>Use routine defaults</button></fieldset>
        <fieldset><legend>Equipment and support for this session</legend><div className="mobility-filters">
          {supports.map(item => <label key={item}><input type="checkbox" checked={support.includes(item)} onChange={e => setSupport(e.target.checked ? [...support,item] : support.filter(value => value !== item))}/>{supportNames[item]}</label>)}
          {equipment.map(item => <label key={item}><input type="checkbox" checked={!removedEquipment.includes(item)}
            onChange={e => setRemovedEquipment(e.target.checked ? removedEquipment.filter(value => value !== item) : [...removedEquipment,item])}/>{equipmentOptions.find(option => option.id === item)?.label}</label>)}
        </div></fieldset>
      </details>
      <details className="mobility-customize"><summary>Preview movements</summary>
        <ol className="mobility-steps">
          {preview.steps.map(step => <li key={step.exercise.id}>
            <button className="mobility-preview-move" onClick={() => onOpen(step.exercise.id)} aria-label={`View guide for ${step.exercise.name}`}>
              <MovementIllustration id={step.exercise.id} name={step.exercise.name} compact/>
              <span><strong>{step.exercise.name}</strong><small>{movementModes[step.mode]} · {stepLabel(step)}{step.support ? ` · ${supportNames[step.support]}` : ''}</small></span>
            </button>
            <details><summary>Exercise preferences</summary><ExerciseActions exercise={step.exercise} prefs={prefs} logs={logs} onSave={onSavePreferences}/></details>
          </li>)}
        </ol>
      </details>
    </section>
    <section className="settings-section mobility-history" aria-labelledby="mobility-history">
      <h2 id="mobility-history">Session history</h2>
      {latest.length ? <ul>{latest.map(entry => <li key={entry.id}>
        <div><strong>{mobilityRoutines[entry.type]?.name ?? 'Mobility session'}</strong>
          <span>{entry.minutes} min · {entry.exerciseIds.length} movements{entry.feedback ? ` · ${entry.feedback}` : ''}</span></div>
        <time dateTime={entry.day}>{new Date(entry.day + 'T12:00:00').toLocaleDateString(undefined,{month:'short',day:'numeric'})}</time>
      </li>)}</ul> : <p>Your completed routines will appear here.</p>}
    </section>
  </div>
}

function GuidedMobility({ session, options, prefs, logs, onOpen, onExit, onSave }: {
  session: MobilitySession; options: MobilityOptions; prefs: TrainingPreferences; logs: WorkoutLog[]
  onOpen: Props['onOpen']; onExit: () => void; onSave: Props['onComplete']
}) {
  const [queue, setQueue] = useState(session.steps)
  const [completed, setCompleted] = useState<MobilityStep[]>([])
  const [index, setIndex] = useState(session.preparationSeconds ? -1 : 0)
  const [prepared, setPrepared] = useState(false)
  const [side, setSide] = useState(0)
  const [left, setLeft] = useState(session.preparationSeconds || queue[0]?.amount || 0)
  const [deadline, setDeadline] = useState<number | null>(null)
  const [feedback, setFeedback] = useState<MobilityFeedback | ''>('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const preparing = index < 0
  const step = queue[index]
  useEffect(() => { heading.current?.focus() }, [index,step?.exercise.id])
  useEffect(() => {
    if (deadline === null) return
    const timer = window.setInterval(() => {
      const seconds = Math.max(0,Math.ceil((deadline - Date.now()) / 1000))
      setLeft(seconds)
      if (seconds === 0) { window.clearInterval(timer); setDeadline(null); playWorkoutCue('timer') }
    },100)
    return () => window.clearInterval(timer)
  },[deadline])

  function resetTimer(next?: MobilityStep) {
    setDeadline(null)
    setLeft(next?.amount ?? 0)
  }
  function advance(skip = false) {
    if (!step) return
    if (!skip && step.perSide && side === 0) {
      setSide(1); resetTimer(step); return
    }
    if (!skip) setCompleted(previous => [...previous,step])
    setSide(0); setIndex(index + 1); resetTimer(queue[index + 1])
  }
  const save = async () => {
    if (!completed.length || busy) return
    setBusy(true); setMessage('')
    prepareWorkoutCues()
    try {
      await onSave({ ...session, steps:completed,
        minutes:Math.ceil(((prepared ? session.preparationSeconds ?? 0 : 0) + completed.reduce((seconds,item) => seconds + item.seconds,0)) / 60), feedback:feedback || undefined })
      playWorkoutCue('completed')
    } catch { setMessage('Could not save the session. Try again.'); setBusy(false) }
  }
  const toggleTimer = () => {
    if (deadline === null) {
      prepareWorkoutCues()
      setDeadline(Date.now() + left * 1000)
    } else {
      setLeft(Math.max(0,Math.ceil((deadline - Date.now()) / 1000)))
      setDeadline(null)
    }
  }
  const finishPreparation = (done: boolean) => { setPrepared(done); setIndex(0); resetTimer(queue[0]) }
  const alternatives = step && side === 0 ? mobilityAlternatives(step,{...session,steps:queue},options,prefs,logs) : []
  return <section className="settings-section mobility-session" aria-label="Guided mobility session">
    <div className="eyebrow">{mobilityRoutines[session.type].name} · {preparing ? 'Warm-up' : step ? `Step ${index + 1} of ${queue.length}` : 'Review'}</div>
    <progress value={Math.max(index,0)} max={queue.length} aria-label="Session progress"/>
    <h2 ref={heading} tabIndex={-1}>{preparing ? 'Easy movement warm-up' : step?.exercise.name ?? 'Session summary'}</h2>
    {preparing ? <>
      <p>Walk easily or move gently at a comfortable pace before the stretches.</p>
      <div className="mobility-timer" role="timer" aria-label="Time remaining">{Math.floor(left / 60)}:{String(left % 60).padStart(2,'0')}</div>
      {left === 0 && <p role="status">Time is up.</p>}
      <div className="mobility-controls">
        <button className="secondary-button" disabled={!left} onClick={toggleTimer}>{deadline === null ? 'Start or resume timer' : 'Pause timer'}</button>
        <button className="primary-button" onClick={() => finishPreparation(true)}>Finish warm-up</button>
        <button className="secondary-button" onClick={() => finishPreparation(false)}>Skip warm-up</button>
        <button className="secondary-button" onClick={onExit}>Exit session</button>
      </div>
    </> : step ? <>
      {!!exerciseFrames(step.exercise.id).length && <MovementIllustration id={step.exercise.id} name={step.exercise.name}/>}
      <p>{step.exercise.cue}</p>
      <p><strong>{stepLabel(step)}</strong>{step.perSide && <span role="status"> · Side {side + 1} of 2</span>}{step.support && ` · Use a ${supportNames[step.support].toLowerCase()}`}</p>
      <button className="secondary-button" onClick={() => {
        if (deadline !== null) {
          setLeft(Math.max(0,Math.ceil((deadline - Date.now()) / 1000))); setDeadline(null)
        }
        onOpen(step.exercise.id)
      }}>View movement guide</button>
      {step.unit === 'seconds' && <div className="mobility-timer" role="timer" aria-label="Time remaining">{Math.floor(left / 60)}:{String(left % 60).padStart(2,'0')}</div>}
      {step.unit === 'seconds' && left === 0 && <p role="status">Time is up.</p>}
      <div className="mobility-controls">
        {step.unit === 'seconds' && <button className="secondary-button" disabled={!left} onClick={toggleTimer}>{deadline === null ? (left < step.amount ? 'Resume timer' : 'Start timer') : 'Pause timer'}</button>}
        <button className="primary-button" onClick={() => advance()}>{step.perSide && side === 0 ? 'Complete side' : 'Complete movement'}</button>
        <button className="secondary-button" onClick={() => advance(true)}>Skip movement</button>
        <button className="secondary-button" onClick={onExit}>Exit session</button>
      </div>
      {!!alternatives.length && <label className="mobility-substitution">Substitute movement
        <select value="" onChange={event => {
          const alternative = alternatives.find(item => item.exercise.id === event.target.value)
          if (alternative) { setQueue(queue.map((item,i) => i === index ? alternative : item)); resetTimer(alternative) }
        }}><option value="">Choose a reviewed alternative</option>
          {alternatives.map(item => <option key={item.exercise.id} value={item.exercise.id}>{item.exercise.name}</option>)}
        </select>
      </label>}
    </> : <>
      <p>{completed.length} of {queue.length} movements completed</p>
      <label className="mobility-substitution">How did it feel? (optional)
        <select value={feedback} onChange={e => setFeedback(e.target.value as MobilityFeedback | '')}>
          <option value="">Leave blank</option>{feedbackOptions.map(item => <option key={item} value={item}>{item}</option>)}
        </select>
      </label>
      <div className="mobility-controls">
        <button className="primary-button" disabled={!completed.length || busy} onClick={() => void save()}>{busy ? 'Saving…' : 'Finish & save'}</button>
        <button className="secondary-button" disabled={busy} onClick={onExit}>Exit session</button>
      </div>
    </>}
    {message && <p role="alert">{message}</p>}
  </section>
}

export async function saveMobilityCloud(session: MobilitySession): Promise<MobilityLog> {
  if (!supabase) throw new Error('Cloud unavailable')
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) throw new Error('Sign in to save')
  const completedAt = new Date().toISOString()
  const day = localDay(new Date(completedAt))
  const exerciseIds = session.steps.map(step => step.exercise.id)
  const { data, error } = await supabase.from('mobility_sessions').upsert({
    user_id:user.id, session_type:session.type, local_day:day, duration:session.minutes,
    regions:session.regions, exercise_ids:exerciseIds, completed_at:completedAt, ...(session.feedback ? {feedback:session.feedback} : {}),
  },{onConflict:'user_id,session_type,local_day'}).select('id').single()
  if (error) throw error
  return {id:data.id,type:session.type,day,minutes:session.minutes,regions:session.regions,exerciseIds,completedAt,feedback:session.feedback}
}
