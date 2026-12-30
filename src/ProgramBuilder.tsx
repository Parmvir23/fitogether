import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, CalendarDays, Check, Clock3, Dumbbell, Play, RefreshCw, Settings2, ShieldCheck } from 'lucide-react'
import type { Exercise, MemberId, WorkoutLog } from './domain'
import { alternativesFor, type TrainingPreferences } from './training'
import { copyProgramDraft, generateTrainingProgram, internalSeed, programWeeks, validateTrainingProgram, type TrainingProgram } from './trainingProgram'
import { planMinutes, prescribe, weeklySetTotals } from './sessionPlanning'
import './training-program.css'

const dayNames = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat']

export function ProgramBuilder({ memberId, profileScope, initialDay, prefs, logs, draft, active, archived, onBack, onEditProfile, onSaveDraft, onActivate, onExerciseOpen }: {
  memberId: MemberId; profileScope?: string; initialDay?: number; prefs: TrainingPreferences; logs: WorkoutLog[]
  draft: TrainingProgram | null; active: TrainingProgram | null; archived: TrainingProgram[]
  onBack: () => void; onEditProfile: () => void
  onSaveDraft: (program: TrainingProgram) => Promise<void>
  onActivate: (programId: string) => Promise<void>
  onExerciseOpen: (exercise: Exercise) => void
}) {
  const [program, setProgram] = useState<TrainingProgram | null>(draft ?? active)
  const [week, setWeek] = useState(0)
  const [day, setDay] = useState<number | null>(initialDay ?? null)
  const [errors, setErrors] = useState<string[]>([])
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { setProgram(draft ?? active) }, [draft, active])
  const programErrors = useMemo(() => program ? validateTrainingProgram(program, prefs, logs) : [], [program, prefs, logs])
  const currentWeek = program?.weeks[week]
  const selectedDay = day ?? currentWeek?.sessions[0]?.day ?? prefs.trainingDays[0] ?? 1
  const currentSession = currentWeek?.sessions.find(session => session.day === selectedDay)
  const hasCurrentActive = !!active && program?.id === active.id && program.status === 'active'

  const generate = async () => {
    setBusy(true); setErrors([]); setStatus('')
    try {
      const result = generateTrainingProgram(prefs, logs, memberId, internalSeed, new Date(), profileScope)
      if (!result.program) { setErrors(result.errors); setStatus(''); return }
      if (active?.id === result.program.id) {
        setProgram(active); setStatus('This schedule already matches your active program.')
        return
      }
      const prior = archived.find(item => item.id === result.program!.id)
      const version = Math.max(0,active?.version ?? 0,...archived.map(item => item.version)) + 1
      const generated = copyProgramDraft(result.program,prior ? crypto.randomUUID() : result.program.id,version)
      await onSaveDraft(generated)
      setProgram(generated); setWeek(0); setDay(generated.weeks[0]?.sessions[0]?.day ?? null)
      setStatus('Draft saved. Review each week before activating it.')
    } catch (error) { setErrors([error instanceof Error ? error.message : 'Could not save this draft.']) }
    finally { setBusy(false) }
  }

  const replaceExercise = async (oldId: string, next: Exercise) => {
    if (!program) return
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
    setBusy(true); setErrors([]); setStatus('')
    try { await onSaveDraft(nextProgram); setProgram(nextProgram); setStatus('Substitution saved to the draft.') }
    catch (error) { setErrors([error instanceof Error ? error.message : 'Could not save this substitution.']) }
    finally { setBusy(false) }
  }

  const activate = async () => {
    if (!program || programErrors.length) { setErrors(programErrors.length ? programErrors : ['Generate a draft first.']); return }
    setBusy(true); setErrors([]); setStatus('')
    try { await onActivate(program.id); setProgram({ ...program, status:'active' }); setStatus('Program activated for this profile.') }
    catch (error) { setErrors([error instanceof Error ? error.message : 'Could not activate this program.']) }
    finally { setBusy(false) }
  }

  return <section className="program-builder">
    <button className="program-back" onClick={onBack}><ArrowLeft size={16}/> Workouts</button>
    <div className="program-heading"><h1>Build your program</h1><p>Create a four-week plan from your saved profile, review each session, then activate it.</p></div>
    <div className="program-layout">
      <aside className="program-profile">
        <div className="program-card-title"><Settings2 size={18}/><strong>Your profile</strong><span>Saved</span></div>
        <dl>
          <div><dt>Primary goal</dt><dd>{prefs.primaryGoal.replace('-', ' ')}</dd></div>
          {prefs.secondaryGoals.length > 0 && <div><dt>Also focusing on</dt><dd>{prefs.secondaryGoals.map(goal => goal.replace('-', ' ')).join(', ')}</dd></div>}
          <div><dt>Training frequency</dt><dd>{prefs.weeklyFrequency} days · {prefs.trainingDays.map(item => dayNames[item]).join(', ')}</dd></div>
          <div><dt>Session length</dt><dd>{prefs.minutes} minutes</dd></div>
          <div><dt>Location</dt><dd>{prefs.location}</dd></div>
          <div><dt>Equipment</dt><dd>{[...prefs.equipment.map(item => item === 'dumbbells' ? 'dumbbells' : item === 'kettlebell' ? 'kettlebells' : item), ...prefs.equipmentItems.map(item => item.name)].join(', ') || 'Bodyweight and home basics'}</dd></div>
        </dl>
        {(prefs.limitedAreas.length > 0 || prefs.limitedPatterns.length > 0 || prefs.excludedExerciseIds.length > 0) && <p className="program-limit-note">Your selected limits and avoid list are applied before exercises are chosen.</p>}
        <button className="secondary-button" onClick={onEditProfile}><Settings2 size={15}/> Edit training profile</button>
      </aside>

      <div className="program-main">
        <section className="program-draft-banner">
          <div><Dumbbell size={20}/><div><strong>{hasCurrentActive ? 'Active program' : 'Program draft'}</strong><p>{hasCurrentActive ? 'Your current schedule and saved version.' : 'Generated from your profile. Review or adjust before activation.'}</p></div></div>
          <span className={hasCurrentActive ? 'program-state active' : 'program-state'}>{hasCurrentActive ? 'ACTIVE' : program ? 'DRAFT' : 'NOT GENERATED'}</span>
        </section>
        <div className="program-actions-row">
          <button className="secondary-button" disabled={busy} onClick={() => void generate()}><RefreshCw size={15}/>{program ? 'Regenerate draft' : 'Build draft'}</button>
        </div>
        {programErrors.length > 0 && program && <div className="program-warning" role="alert"><strong>Profile changed since this program was saved.</strong><span>Regenerate a draft before using it. {programErrors[0]}</span></div>}
        {prefs.painReported && <div className="program-warning" role="alert"><strong>Program generation is paused.</strong><span>Fitogether does not prescribe exercises to treat pain or significant limitations.</span></div>}
        {program && <>
          {program.warnings.map(warning => <div className="program-warning" key={warning}><ShieldCheck size={17}/><span>{warning}</span></div>)}
          <section className="program-schedule">
            <div className="program-section-heading"><div><h2>Weekly schedule</h2><p>Four weeks · {program.settingsSnapshot.weeklyFrequency} sessions per week</p></div></div>
            <div className="program-week-tabs" role="tablist" aria-label="Program week">
              {Array.from({ length:programWeeks }, (_, index) => <button key={index} role="tab" aria-selected={week === index} onClick={() => { setWeek(index); setDay(program.weeks[index]?.sessions[0]?.day ?? null) }}>Week {index + 1}</button>)}
            </div>
            <div className="program-week-content">
              <div className="program-day-list">
                {dayNames.map((name, dayIndex) => {
                  const session = currentWeek?.sessions.find(item => item.day === dayIndex)
                  return <button key={dayIndex} className={`program-day ${selectedDay === dayIndex ? 'selected' : ''}`} onClick={() => setDay(dayIndex)}>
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
          <div className="program-footer-actions">
            <span>{program.status === 'active' ? 'Saved to your profile' : 'Review before activating'}</span>
            <button className="primary-button" disabled={busy || hasCurrentActive || programErrors.length > 0} onClick={() => void activate()}><Play size={15}/>{busy ? 'Saving…' : hasCurrentActive ? 'Program active' : 'Activate program'}</button>
          </div>
        </>}
        {!program && <div className="program-empty"><CalendarDays size={24}/><strong>Your program starts with your profile.</strong><span>Build a draft to see its weekly schedule, movement choices and time estimates before activation.</span></div>}
        {errors.map(error => <p className="program-error" role="alert" key={error}>{error}</p>)}
        {status && <p className="program-status" role="status"><Check size={16}/>{status}</p>}
      </div>
    </div>
    <button className="program-back bottom" onClick={onBack}><ArrowLeft size={16}/> Return to workouts</button>
  </section>
}

