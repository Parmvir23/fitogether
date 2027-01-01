import { useMemo, useRef, useState } from 'react'
import { ArrowLeft, CalendarDays, Check, Clock3, Dumbbell, Play, RefreshCw, Settings2 } from 'lucide-react'
import type { Exercise, MemberId, WorkoutLog } from './domain'
import { alternativesFor, equipmentOptions, splitOptions, type TrainingPreferences } from './training'
import { copyProgramDraft, generateTrainingProgram, internalSeed, matchesProgramPreferences, programPlanNotes, programWeeks, validateTrainingProgram, type TrainingProgram } from './trainingProgram'
import { planMinutes, prescribe, scheduleSessions, sessionNames, trainingDayNames, weeklySetTotals } from './sessionPlanning'
import './training-program.css'

const dayNames = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat']

export function ProgramBuilder({ memberId, profileScope, selection, onSelectionChange, prefs, logs, draft, active, archived, onBack, onEditProfile, onSaveDraft, onActivate, onExerciseOpen }: {
  selection: {week:number;day?:number}; onSelectionChange: (selection:{week:number;day?:number}) => void
  memberId: MemberId; profileScope?: string; prefs: TrainingPreferences; logs: WorkoutLog[]
  draft: TrainingProgram | null; active: TrainingProgram | null; archived: TrainingProgram[]
  onBack: () => void; onEditProfile: () => void
  onSaveDraft: (program: TrainingProgram) => Promise<void>
  onActivate: (programId: string) => Promise<void>
  onExerciseOpen: (exercise: Exercise) => void
}) {
  const program = draft ?? active
  const { week, day } = selection
  const [errors, setErrors] = useState<string[]>([])
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  const programErrors = useMemo(() => program ? validateTrainingProgram(program, prefs, logs) : [], [program, prefs, logs])
  const preflight = useMemo(() => generateTrainingProgram(prefs, logs, memberId, internalSeed, new Date(), profileScope),
    [prefs, logs, memberId, profileScope])
  const schedule = scheduleSessions(prefs)
  const outdated = !!program && (programErrors.length > 0 || !matchesProgramPreferences(program, prefs))
  const currentWeek = program?.weeks[week]
  const selectedDay = day ?? currentWeek?.sessions[0]?.day ?? prefs.trainingDays[0] ?? 1
  const currentSession = currentWeek?.sessions.find(session => session.day === selectedDay)
  const notes = program && !outdated ? programPlanNotes(program) : []
  const hasCurrentActive = program?.status === 'active'

  const startSave = () => {
    if (pending.current) return false
    pending.current = true
    setBusy(true); setErrors([]); setStatus('')
    return true
  }
  const finishSave = () => { pending.current = false; setBusy(false) }
  const generate = async () => {
    if (preflight.errors.length || !startSave()) return
    try {
      const result = generateTrainingProgram(prefs, logs, memberId, internalSeed, new Date(), profileScope)
      if (!result.program) { setErrors(result.errors); return }
      const previouslyPublished = active?.id === result.program.id || archived.some(item => item.id === result.program?.id)
      const id = draft?.id ?? (previouslyPublished ? crypto.randomUUID() : result.program.id)
      const version = Math.max(0, active?.version ?? 0, ...archived.map(item => item.version)) + 1
      const generated = copyProgramDraft(result.program, id, version)
      await onSaveDraft(generated)
      const sessions = generated.weeks[week]?.sessions
      onSelectionChange({ week, day: sessions?.some(session => session.day === selectedDay) ? selectedDay : sessions?.[0]?.day })
      setStatus(draft || active ? 'Draft regenerated and saved.' : 'Draft saved. Review the schedule before activating it.')
    } catch (error) { setErrors([error instanceof Error ? error.message : 'Could not save this draft.']) }
    finally { finishSave() }
  }

  const replaceExercise = async (oldId: string, next: Exercise) => {
    if (!program || outdated || pending.current) return
    const id = program.status === 'active' ? crypto.randomUUID() : program.id
    const version = program.status === 'active' ? program.version + 1 : program.version
    const copied = copyProgramDraft({...program,revision:undefined},id,version)
    const nextProgram: TrainingProgram = {
      ...copied,
      weeks:copied.weeks.map(item => ({ ...item, sessions:item.sessions.map(session => {
        const original = session.exercises.find(exercise => exercise.id === oldId)
        if (session.day !== selectedDay || !original) return { ...session, programId:id, programVersion:version }
        const replacement = session.sessionType ? prescribe(next,prefs,original.workSets || 1) : next
        const exercises = session.exercises.map(exercise => exercise.id === oldId ? replacement : exercise)
        const duration = session.sessionType ? planMinutes(exercises) : session.duration
        return { ...session, programId:id, programVersion:version, exercises, duration, estimatedMinutes:duration,
          optionalExercises:session.optionalExercises?.filter(e => e.id !== replacement.id).reduce<Exercise[]>((accepted,e) =>
            planMinutes([...exercises,...accepted,e]) <= prefs.minutes ? [...accepted,e] : accepted,[]) }
      }) })),
    }
    nextProgram.weeklyVolume = weeklySetTotals(nextProgram.weeks[0]?.sessions ?? [])
    const issues = validateTrainingProgram(nextProgram,prefs,logs)
    if (issues.length) { setErrors(issues); return }
    if (!startSave()) return
    try { await onSaveDraft(nextProgram); setStatus('Substitution saved to the draft.') }
    catch (error) { setErrors([error instanceof Error ? error.message : 'Could not save this substitution.']) }
    finally { finishSave() }
  }

  const activate = async () => {
    if (!program || outdated || hasCurrentActive || !startSave()) return
    try { await onActivate(program.id); setStatus('Program activated for this profile.') }
    catch (error) { setErrors([error instanceof Error ? error.message : 'Could not activate this program.']) }
    finally { finishSave() }
  }

  return <section className="program-builder">
    <button className="program-back" disabled={busy} onClick={onBack}><ArrowLeft size={16}/> Workouts</button>
    <div className="program-heading"><h1>Build your program</h1><p>Create a four-week plan from your saved profile, review each session, then activate it.</p></div>
    <div className="program-layout">
      <aside className="program-profile">
        <div className="program-card-title"><Settings2 size={18}/><strong>Your profile</strong><span>Saved</span></div>
        <dl>
          <div><dt>Primary goal</dt><dd>{prefs.primaryGoal.replace('-', ' ')}</dd></div>
          {prefs.secondaryGoals.length > 0 && <div><dt>Also focusing on</dt><dd>{prefs.secondaryGoals.map(goal => goal.replace('-', ' ')).join(', ')}</dd></div>}
          <div><dt>Workout split</dt><dd>{splitOptions[prefs.split ?? 'auto']}</dd></div>
          <div><dt>Scheduled days</dt><dd>{prefs.weeklyFrequency} sessions · {schedule.days.map(day => trainingDayNames[day]).join(', ')}</dd></div>
          {schedule.types && <div><dt>Weekly split</dt><dd>{schedule.types.map(type => sessionNames[type]).join(' · ')}</dd></div>}
          <div><dt>Session length</dt><dd>{prefs.minutes} minutes</dd></div>
          <div><dt>Location</dt><dd>{prefs.location}</dd></div>
          <div><dt>Equipment</dt><dd>{[...prefs.equipment.map(item => equipmentOptions.find(option => option.id === item)?.label ?? item), ...prefs.equipmentItems.map(item => item.name)].join(', ') || 'Bodyweight and home basics'}</dd></div>
        </dl>
        {(prefs.limitedAreas.length > 0 || prefs.limitedPatterns.length > 0 || prefs.excludedExerciseIds.length > 0) && <p className="program-limit-note">Your selected limits and avoid list are applied before exercises are chosen.</p>}
        <p className="program-limit-note">Each selected day gets one session. The split assigns muscle groups so they can recover between strength sessions.</p>
        <button className="secondary-button" disabled={busy} onClick={onEditProfile}><Settings2 size={15}/> Edit training profile</button>
      </aside>

      <div className="program-main">
        <section className="program-draft-banner">
          <div><Dumbbell size={20}/><div>
            <strong>{outdated ? 'Program needs an update' : hasCurrentActive ? 'Active program' : program ? 'Saved draft' : 'No draft yet'}</strong>
            <p>{outdated ? 'Your profile changed. Regenerate using your current schedule and preferences.'
              : hasCurrentActive ? 'This program is on your workout calendar.'
              : program ? 'Review the draft before activating it.' : 'Build a draft from your current profile.'}</p>
          </div></div>
        </section>
        <div className="program-actions-row">
          {preflight.errors.map(error => <p className="program-error" role="alert" key={error}>{error}</p>)}
          {!!preflight.errors.length && <button className="subtle-link" disabled={busy} onClick={onEditProfile}>Adjust schedule or equipment</button>}
          <button className="primary-button" disabled={busy || !!preflight.errors.length} onClick={() => void generate()}>
            <RefreshCw size={16}/>{busy ? 'Working…' : program ? 'Regenerate draft' : 'Build draft'}
          </button>
          {errors.map(error => <p className="program-error" role="alert" key={error}>{error}</p>)}
          {status && <p className="program-status" role="status"><Check size={16}/>{status}</p>}
        </div>
        {program && !outdated && <>
          <section className="program-schedule">
            <div className="program-section-heading"><div><h2>Weekly schedule</h2><p>Four weeks · {program.settingsSnapshot.weeklyFrequency} sessions per week</p></div></div>
            <div className="program-week-tabs" role="tablist" aria-label="Program week">
              {Array.from({ length:programWeeks }, (_, index) => <button key={index} role="tab" aria-selected={week === index} onClick={() => onSelectionChange({ week:index, day:selectedDay })}>Week {index + 1}</button>)}
            </div>
            <div className="program-week-content">
              <div className="program-day-list">
                {[1,2,3,4,5,6,0].map(dayIndex => {
                  const name = dayNames[dayIndex]
                  const session = currentWeek?.sessions.find(item => item.day === dayIndex)
                  return <button key={dayIndex} className={`program-day ${selectedDay === dayIndex ? 'selected' : ''}`} aria-pressed={selectedDay === dayIndex} onClick={() => onSelectionChange({ week, day:dayIndex })}>
                    <span className="program-day-name">{name}</span>
                    <span className="program-day-title">{session?.title ?? 'Rest & recovery'}</span>
                    <span className="program-day-time">{session ? `~${session.estimatedMinutes ?? session.duration} min` : 'Rest day'}</span>
                  </button>
                })}
              </div>
              <div className="program-session-detail">
                {currentSession ? <>
                  <div className="program-session-header"><div><h3>{currentSession.title}</h3><p>{currentSession.focus}</p></div><span><CalendarDays size={14}/> Week {week + 1} · {dayNames[selectedDay]}</span></div>
                  <p className="program-estimate"><Clock3 size={15}/> Estimated {currentSession.estimatedMinutes ?? currentSession.duration} minutes · includes warm-up, rest and cooldown</p>
                  <p className="program-warmup"><strong>Warm-up:</strong> {currentSession.warmup}</p>
                  <h4>Exercises ({currentSession.exercises.length})</h4>
                  <div className="program-exercise-list">{currentSession.exercises.map(exercise => {
                    const blockedIds = currentSession.exercises.filter(item => item.id !== exercise.id).map(item => item.id)
                    const alternatives = alternativesFor(exercise, prefs, blockedIds, logs)
                    return <article className="program-exercise" key={exercise.id}>
                      <button className="program-exercise-name" onClick={() => onExerciseOpen(exercise)}><strong>{exercise.name}</strong><span>{exercise.focus} · {exercise.prescription} · {exercise.duration}</span>{exercise.loadGuide && <span>{exercise.loadGuide}</span>}</button>
                      {alternatives.length > 0 && <label className="program-swap">Swap<select aria-label={`Swap ${exercise.name}`} disabled={busy} value="" onChange={event => { const replacement = alternatives.find(item => item.id === event.target.value); if (replacement) void replaceExercise(exercise.id, replacement) }}><option value="">Choose reviewed alternative</option>{alternatives.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
                    </article>
                  })}</div>
                  {!!currentSession.optionalExercises?.length && <details>
                    <summary>Optional accessories</summary>
                    {currentSession.optionalExercises.map(e => <p key={e.id}><button className="subtle-link" onClick={() => onExerciseOpen(e)}>{e.name}</button> · {e.prescription}</p>)}
                  </details>}
                  <p className="program-rest"><strong>Rest:</strong> {currentSession.restPeriod}</p>
                  <p className="program-cooldown"><strong>Cooldown:</strong> {currentSession.cooldown}</p>
                </> : <div className="program-rest-day"><CalendarDays size={22}/><strong>Rest & recovery</strong><span>Keep this day free or use a separate gentle mobility session. There is no need to catch up.</span></div>}
              </div>
            </div>
          </section>
          {!!program.weeklyVolume && Object.keys(program.weeklyVolume).length > 0 && <details className="mobility-customize">
            <summary>Weekly strength volume</summary>
            <ul>{Object.entries(program.weeklyVolume).sort(([a],[b]) => a.localeCompare(b)).map(([muscle,sets]) =>
              <li key={muscle}>{muscle} · {sets} working sets</li>)}</ul>
          </details>}
          {!!notes.length && <section className="program-notes">
            <h2>Plan notes</h2>
            <ul>{notes.map(note => <li key={note}>{note}</li>)}</ul>
          </section>}
          <div className="program-footer-actions">
            <span>{program.status === 'active' ? 'Saved to your profile' : 'Review before activating'}</span>
            <button className="primary-button" disabled={busy || hasCurrentActive || programErrors.length > 0} onClick={() => void activate()}><Play size={15}/>{busy ? 'Saving…' : hasCurrentActive ? 'Program active' : 'Activate program'}</button>
          </div>
        </>}

      </div>
    </div>
    <button className="program-back bottom" disabled={busy} onClick={onBack}><ArrowLeft size={16}/> Return to workouts</button>
  </section>
}

