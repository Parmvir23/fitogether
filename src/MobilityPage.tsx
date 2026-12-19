import { useEffect, useState } from 'react'
import type { WorkoutLog } from './domain'
import { localDay, makeMobility, regionOptions, type MobilityLength, type MobilityLog, type MobilitySession, type MobilityType, type Region } from './mobility'
import { alternativesFor, type TrainingPreferences } from './training'
import { hasIllustration, MovementIllustration } from './MovementIllustration'
import { exerciseDemo } from './exerciseMedia'
import { ExerciseActions } from './ExerciseActions'
import { supabase } from './lib/supabase'

export function MobilityPage({ prefs, logs, history, onComplete, onOpen, onSavePreferences, onReturn, initialType = 'morning' }: {
  initialType?: MobilityType; prefs: TrainingPreferences; logs: WorkoutLog[]; history: MobilityLog[]
  onComplete: (session: MobilitySession) => Promise<void>; onOpen: (id: string) => void; onSavePreferences: (p: TrainingPreferences) => Promise<void>; onReturn?: () => void
}) {
  const [type, setType] = useState<MobilityType>(initialType)
  const [length, setLength] = useState<MobilityLength>('standard')
  const [regions, setRegions] = useState<Region[]>([])
  const [session, setSession] = useState<MobilitySession | null>(null)
  const [index, setIndex] = useState(0)
  const [remaining, setRemaining] = useState(0)
  const [running, setRunning] = useState(false)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [changes, setChanges] = useState<Record<string, string>>({})
  const base = makeMobility(type, length, regions, prefs, logs)
  const preview: MobilitySession = { ...base, steps: base.steps.flatMap(s => {
    const change = changes[s.exercise.id]
    if (change === 'skip') return []
    if (!change) return [s]
    const alternative = alternativesFor(s.exercise, prefs, 0, base.steps.map(x => x.exercise.id), logs).find(x => x.id === change)
    return alternative ? [{ ...s, exercise: alternative }] : [s]
  }) }
  preview.minutes = Math.round(preview.steps.reduce((n,s) => n + s.seconds, 0) / 60)
  const step = session?.steps[index]
  useEffect(() => {
    if (!running) return
    const deadline = Date.now() + remaining * 1000
    const timer = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000))
      setRemaining(left)
      if (!left) setRunning(false)
    }, 250)
    return () => window.clearInterval(timer)
    // A new deadline is created only when resuming or changing steps.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, index])
  const start = () => {
    if (!preview.steps.length) return
    setSession(preview); setIndex(0); setRemaining(preview.steps[0]!.seconds); setRunning(false); setMessage('')
  }
  const next = async () => {
    if (!session) return
    setRunning(false)
    const following = session.steps[index + 1]
    if (following) { setIndex(index + 1); setRemaining(following.seconds); return }
    setBusy(true)
    try { await onComplete(session); setSession(null); setMessage('Mobility session saved.') }
    catch { setMessage('Could not save this session. Please try again.') }
    finally { setBusy(false) }
  }
  if (session && step) return <section className="settings-section mobility-session" aria-label="Guided mobility session">
    <div className="eyebrow">{session.type === 'morning' ? 'MORNING RESET' : 'EVENING UNWIND'} · {index + 1} OF {session.steps.length}</div>
    <progress value={index} max={session.steps.length} aria-label="Session progress"/>
    <h2>{step.exercise.name}</h2>
    {hasIllustration(step.exercise.id) ? <MovementIllustration id={step.exercise.id} name={step.exercise.name}/>
      : step.exercise.demoUrl ? <a href={step.exercise.demoUrl} target="_blank" rel="noreferrer">Open demonstration ↗</a>
      : <img className="mobility-demo-image" src={exerciseDemo(step.exercise).start} alt={step.exercise.name + ' starting position'}/>}<p>{step.warmup ? 'Warm up gently before stretching.' : step.exercise.cue}</p>
    {!step.warmup && <button className="secondary-button" onClick={() => onOpen(step.exercise.id)}>View movement guide</button>}
    <div className="mobility-timer" role="timer">{Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2,'0')}</div>
    <div className="action-fields">
      <button className="primary-button" disabled={!remaining || busy} onClick={() => setRunning(v => !v)}>{running ? 'Pause timer' : 'Start timer'}</button>
      <button className="secondary-button" disabled={busy} onClick={() => void next()}>{index + 1 === session.steps.length ? 'Finish & save' : 'Done, next movement'}</button>
      <button className="secondary-button" disabled={busy} onClick={() => { setRunning(false); setSession(null); setMessage('') }}>Exit session</button>
    </div>
    {message && <p role="status">{message}</p>}
  </section>
  return <>
    <div className="welcome-row"><div><div className="eyebrow">DAILY MOVEMENT</div><h1>Mobility<span>.</span></h1><p className="lead">Independent sessions for training days and rest days.</p></div></div>
    {onReturn && <button className="secondary-button" onClick={onReturn}>Return to workout</button>}
    <section className="settings-section action-fields">
      {!!Object.keys(changes).length && <button className="secondary-button" onClick={() => setChanges({})}>Reset today’s changes</button>}
      <div className="filter-row">{(['morning','evening'] as const).map(t => <button key={t} className={type === t ? 'selected' : ''} onClick={() => { setType(t); setChanges({}) }}>{t === 'morning' ? 'Morning Reset' : 'Evening Unwind'}</button>)}</div>
      <p>{type === 'morning' ? 'Gentle dynamic movement and activation.' : 'Gentle warm-up followed by comfortable static stretches.'}</p>
      <p role="status">{history.some(h => h.type === type && h.day === localDay()) ? 'Completed today' : 'Not completed today'}</p>
      <label>Session length<select value={length} onChange={e => { setLength(e.target.value as MobilityLength); setChanges({}) }}>
        <option value="express">Express</option><option value="standard">Standard</option><option value="extended">Extended</option>
      </select></label>
      <fieldset><legend>Target regions (all if none selected)</legend>{regionOptions.map(r => <label key={r}><input type="checkbox" checked={regions.includes(r)} onChange={e => { setRegions(v => e.target.checked ? [...v,r] : v.filter(x => x !== r)); setChanges({}) }}/> {r}</label>)}</fieldset>
      <h2>{preview.minutes} minutes</h2>
      {preview.steps.map((s,i) => <div key={i} className="suggestion-item"><strong>{s.exercise.name}</strong> · {s.seconds} sec
        {!s.warmup && <><button className="subtle-link" onClick={() => onOpen(s.exercise.id)}> View guide</button>
          <details><summary>Adapt for today</summary>
            <button className="secondary-button" onClick={() => setChanges(v => ({ ...v, [s.exercise.id]: 'skip' }))}>Skip today</button>
            <label>Replace today<select value="" onChange={e => setChanges(v => ({ ...v, [s.exercise.id]: e.target.value }))}>
              <option value="">Choose a compatible movement</option>{alternativesFor(s.exercise, prefs, 0, preview.steps.map(x => x.exercise.id), logs).map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select></label>
            <ExerciseActions exercise={s.exercise} prefs={prefs} logs={logs} onSave={onSavePreferences}/>
          </details></>}
      </div>)}
      {!preview.steps.length && <p>No compatible movements are available with your current preferences.</p>}
      <button className="primary-button" disabled={!preview.steps.some(s => !s.warmup)} onClick={start}>Start session</button>
      {message && <p role="status">{message}</p>}
    </section>
  </>
}

export async function saveMobilityCloud(session: MobilitySession): Promise<MobilityLog> {
  if (!supabase) throw new Error('Cloud unavailable')
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) throw new Error('Sign in to save')
  const completedAt = new Date().toISOString()
  const { data, error } = await supabase.from('mobility_sessions').upsert({
    user_id: user.id, session_type: session.type, local_day: localDay(), duration: session.minutes,
    regions: session.regions, exercise_ids: session.steps.map(s => s.exercise.id), completed_at: completedAt
  }, { onConflict: 'user_id,session_type,local_day' }).select('id').single()
  if (error) throw error
  return { id: data.id, type: session.type, day: localDay(), minutes: session.minutes, regions: session.regions, exerciseIds: session.steps.map(s => s.exercise.id), completedAt }
}
