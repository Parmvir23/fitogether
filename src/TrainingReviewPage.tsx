import { useMemo, useState } from 'react'
import { ArrowLeft, CalendarDays, Check } from 'lucide-react'
import type { MemberId, WorkoutLog } from './domain'
import type { TrainingPreferences } from './training'
import { buildRevision, buildTrainingReview, adjustmentLabel, parseProgression, type Adjustment, type ProgressionDecision } from './adaptiveProgression'
import { localDateKey, programWeekPlans, type TrainingProgram } from './trainingProgram'
import './training-program.css'

const actions = {progress:'Ready to progress',maintain:'Maintain',regress:'Reduce demand',substitute:'Substitute',review:'Needs review'}
const weekdays = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']

export function TrainingReviewPage({program,programs,member,logs,prefs,onSaveSettings,onCommit,onBack,onBuilder}: {
  program: TrainingProgram; programs:TrainingProgram[]; member:MemberId; logs:WorkoutLog[]; prefs:TrainingPreferences
  onSaveSettings: (value:TrainingPreferences) => Promise<void>
  onCommit: (baseId:string,next:TrainingProgram) => Promise<void>
  onBack: () => void; onBuilder: () => void
}) {
  const [now] = useState(() => new Date())
  const settings = useMemo(() => parseProgression(prefs.progression),[prefs.progression])
  const review = useMemo(() => buildTrainingReview(program,programs,logs,member,prefs,settings,now),[program,programs,logs,member,prefs,settings,now])
  const [selected,setSelected] = useState<Record<string,Adjustment>>({})
  const [weightText,setWeightText] = useState(settings.weights.join(', '))
  const [bandText,setBandText] = useState(settings.bands.join(', '))
  const [weightUnit,setWeightUnit] = useState(settings.weightUnit)
  const [pace,setPace] = useState(settings.pace)
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  const [status,setStatus] = useState('')
  const pending = !!program.revision && program.revision.effectiveOn > localDateKey(now)
  const parent = pending && program.revision?.kind === 'review' ? programs.find(item => item.id === program.revision?.parentId) : undefined
  const reviewKey = (decision: ProgressionDecision) => [program.id,decision.exercise.id,...decision.evidenceIds].join(':').slice(0,120)
  const declined = prefs.declinedReviews ?? []
  const manualOptions = (decision: ProgressionDecision): Adjustment[] => {
    const target = review.scheduled.flatMap(session => session.exercises).find(exercise => exercise.id === decision.exercise.id)
    const sets = target?.workSets
    if (decision.action === 'review' || (sets ?? 0) <= 1 || decision.options.some(change => change.field === 'sets')) return []
    return [{field:'sets',value:sets!-1}]
  }
  const withOverrides = {...review,decisions:review.decisions.map(decision => ({...decision,options:[...decision.options,...manualOptions(decision)]}))}
  let revision:TrainingProgram | undefined
  let previewError = ''
  if (!pending && Object.keys(selected).length) {
    try { revision = buildRevision(program,withOverrides,selected,prefs,logs,now) }
    catch (reason) {previewError = reason instanceof Error ? reason.message : 'The preview could not be built.'}
  }
  const preview = revision ? programWeekPlans(revision,new Date(`${review.effectiveOn}T12:00:00`)).filter(session => session.exercises.length) : review.scheduled
  const action = async (run: () => Promise<void>, success: string) => {
    if (busy) return
    setBusy(true);setError('');setStatus('')
    try {await run();setStatus(success)}
    catch (reason) {setError(reason instanceof Error ? reason.message : 'Could not save the review.')}
    finally {setBusy(false)}
  }
  const saveSettings = () => {
    const weights = weightText.split(',').map(text => text.trim()).filter(Boolean).map(Number)
    if (weights.some(weight => !Number.isFinite(weight) || weight <= 0 || weight > 1000)) {setError('Enter available weights as positive numbers separated by commas.');return}
    void action(async () => {
      await onSaveSettings({...prefs,progression:parseProgression({pace,weightUnit,weights,bands:bandText.split(',')})})
      setSelected({})
    },'Progression settings saved.')
  }
  const choose = (id:string,change?:Adjustment) => setSelected(current => {
    if (change) return {...current,[id]:change}
    const remaining = {...current};delete remaining[id];return remaining
  })
  return <section className="program-builder">
    <button className="program-back" onClick={onBack}><ArrowLeft size={16}/> Workouts</button>
    <header className="program-heading"><h1>Weekly training review</h1><p>Review your logged sets and choose what to change next week.</p></header>
    {error && <p className="program-error" role="alert">{error}</p>}
    {status && <p className="program-status" role="status"><Check size={16}/>{status}</p>}
    {pending && <section className="settings-section">
      <h2>{program.revision?.kind === 'undo' ? 'Previous plan restored' : 'Changes scheduled'}</h2>
      <p>{program.revision?.kind === 'undo' ? 'The previous prescriptions will continue.' : `Version ${program.version} starts ${program.revision?.effectiveOn}. This week keeps its saved plan.`}</p>
      {parent && <button className="secondary-button" disabled={busy} onClick={() => void action(async () => {
        const restored = buildRevision(program,review,{},prefs,logs,now,parent)
        await onCommit(program.id,restored)
        setSelected({})
      },'Previous plan restored for next week.')}>Undo scheduled changes</button>}
    </section>}
    <details className="settings-section">
      <summary>Progression settings</summary>
      <div className="set-inputs">
        <label>Pace<select value={pace} onChange={event => setPace(event.target.value as typeof pace)}><option value="standard">Standard</option><option value="conservative">More conservative</option></select></label>
        <label>Weight unit<select value={weightUnit} onChange={event => {setWeightUnit(event.target.value as typeof weightUnit);setWeightText('')}}><option>lb</option><option>kg</option></select></label>
        <label>Available weights per implement<input value={weightText} onChange={event=>setWeightText(event.target.value)} placeholder="10, 11, 12.5"/></label>
        <label>Bands, lightest to heaviest<input value={bandText} onChange={event=>setBandText(event.target.value)} placeholder="Yellow, Red, Green"/></label>
      </div>
      <small>List weights you can actually select and match the band names you log. Leave either blank to keep resistance unchanged.</small>
      <p><button className="secondary-button" disabled={busy} onClick={saveSettings}>Save progression settings</button></p>
    </details>
    {!pending && <section className="settings-section">
      <h2>Exercise decisions</h2>
      {review.missed > 0 && <p>{review.missed} recent scheduled {review.missed === 1 ? 'session was' : 'sessions were'} missed or incomplete. Repeat the plan at your own pace.</p>}
      {review.fatigued > 1 && <p>Multiple recent workouts were rated very hard. Review the proposed reductions before adding work.</p>}
      <div className="program-exercise-list">{withOverrides.decisions.map(decision => {
        const id = decision.exercise.id
        const key = reviewKey(decision)
        const wasDeclined = declined.includes(key)
        return <article className="program-exercise" key={id}>
          <div><strong>{decision.exercise.name} · {wasDeclined ? 'Declined' : actions[decision.action]}</strong>
            <p>{decision.reason}</p>{decision.improvement && <p>{decision.improvement}</p>}
          </div>
          {!!decision.options.length && !wasDeclined && <div className="program-swap">
            <label>Change for {decision.exercise.name}<select disabled={busy} value={selected[id] ? JSON.stringify(selected[id]) : ''}
              onChange={event => choose(id,decision.options.find(option => JSON.stringify(option) === event.target.value))}>
              <option value="">Keep current plan</option>
              {decision.options.map(option => <option key={JSON.stringify(option)} value={JSON.stringify(option)}>
                {adjustmentLabel(option)}{manualOptions(decision).some(manual => JSON.stringify(manual) === JSON.stringify(option)) ? ' (manual reduction)' : ''}
              </option>)}
            </select></label>
            <button className="subtle-link" disabled={busy} onClick={() => void action(async () => {
              await onSaveSettings({...prefs,declinedReviews:[...declined,key].slice(-100)})
              choose(id)
            },'Proposal declined.')}>Decline</button>
          </div>}
          {wasDeclined && <button className="subtle-link" disabled={busy} onClick={() => void action(() =>
            onSaveSettings({...prefs,declinedReviews:declined.filter(value=>value!==key)}),'Proposal restored.')}>Restore proposal</button>}
        </article>
      })}</div>
    </section>}
    <section className="settings-section">
      <h2><CalendarDays size={18}/> Next week · {review.effectiveOn}</h2>
      <ul>{preview.map(session => <li key={session.id}><details><summary>{weekdays[session.day]} · {session.title} · {session.duration} min</summary>
        <ul>{session.exercises.map(exercise => <li key={exercise.id}>{exercise.name} · {exercise.prescription}{exercise.progressionTarget?.load && ` · ${exercise.progressionTarget.load.value} ${exercise.progressionTarget.load.unit}`}{exercise.progressionTarget?.band && ` · ${exercise.progressionTarget.band}`}{exercise.progressionTarget?.technique && ` · ${exercise.progressionTarget.technique}`}</li>)}</ul>
      </details></li>)}</ul>
      {previewError && <p className="program-error" role="alert">{previewError}</p>}
      <div className="program-footer-actions">
        <button className="secondary-button" onClick={onBuilder}>Open program builder</button>
        {!pending && <button className="primary-button" disabled={busy || !revision} onClick={() => revision && void action(async () => {
          await onCommit(program.id,revision)
          setSelected({})
        },'Changes scheduled for next week.')}>Apply selected changes</button>}
      </div>
    </section>
  </section>
}
