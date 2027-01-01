import { useState } from 'react'
import { CalendarDays, Check, Clock3, Dumbbell, Play } from 'lucide-react'
import type { Exercise, WorkoutPlan } from './domain'
import { SessionMovement } from './SessionMovement'
import { weekStart } from './training'
import './workout-dashboard.css'

const days = [1,2,3,4,5,6,0]
const dayFormat = new Intl.DateTimeFormat('en', { weekday:'short' })

export function WorkoutDashboard({ today, getPlan, activeWeek, complete, onStart, onPreviewExercise, onProgram, onSettings, onMobility, scheduleNotice, updatedSchedulePreview }: {
  today: Date; getPlan: (day: number) => WorkoutPlan; activeWeek?: number
  complete: (id: string) => boolean; onStart: (id: string) => void
  onPreviewExercise: (exercise: Exercise) => void; onProgram: (day: number) => void
  updatedSchedulePreview?: boolean; onSettings: () => void; onMobility: () => void; scheduleNotice?: { label: string; message: string }
}) {
  const [day, selectDay] = useState(today.getDay())
  const plan = getPlan(day)
  const hasSession = plan.exercises.length > 0
  const done = hasSession && complete(plan.id)
  return <section className="workout-dashboard">
    <div className="welcome-row"><div><h1>Workouts<span>.</span></h1><p className="lead">Choose a day to see what’s planned.</p></div></div>
    <div className="settings-section workout-program-summary">
      <div><strong>{activeWeek ? 'Active program' : 'Training program'}</strong><p>{activeWeek ? `Week ${activeWeek} of 4` : updatedSchedulePreview ? 'Previewing your new training days. Activate a new program to replace the saved schedule.' : 'Build and activate a four-week plan.'}</p></div>
      <button className="secondary-button" onClick={() => onProgram(day)}>{activeWeek ? 'Review program' : 'Build program'}</button>
    </div>
    {scheduleNotice && <p className="program-warning" role="status">{scheduleNotice.message}</p>}
    <div className="workout-calendar" aria-label="Choose a workout day">
      {days.map((index,offset) => {
        const date = weekStart(today)
        date.setDate(date.getDate() + offset)
        const session = getPlan(index)
        const label = !session.exercises.length ? scheduleNotice?.label ?? 'Rest' : complete(session.id) ? 'Done' : session.kind === 'strength' ? 'Strength' : session.title
        return <button key={index} type="button" aria-pressed={index === day}
          aria-label={`${date.toLocaleDateString('en', {weekday:'long'})}, ${label}`}
          onClick={() => selectDay(index)}>
          <span>{dayFormat.format(date)}</span><strong>{date.getDate()}</strong><small>{label}</small>
        </button>
      })}
    </div>
    <article className="settings-section workout-day-card">
      <div className="workout-card-heading">
        {hasSession ? <Dumbbell size={28} aria-hidden="true"/> : <CalendarDays size={28} aria-hidden="true"/>}
        <div><h2>{plan.title}</h2><p>{plan.focus}</p>
          {hasSession && <div className="workout-card-facts"><span><Clock3 size={14}/>{plan.duration} min</span><span><Dumbbell size={14}/>{plan.exercises.length} exercises</span><span>{done ? <><Check size={14}/>Completed</> : plan.kind === 'strength' ? 'Prescribed strength' : 'Planned movement'}</span></div>}
        </div>
      </div>
      <div className="workout-card-actions">
        {hasSession ? <>
          <button className="primary-button" disabled={done} onClick={() => onStart(plan.id)}><Play size={15}/>{done ? 'Completed' : 'Start'}</button>
          <button className="secondary-button" onClick={() => activeWeek ? onProgram(day) : onSettings()}>Edit</button>
        </> : <button className="secondary-button" onClick={onMobility}>Optional mobility</button>}
      </div>
      {hasSession && <div className="workout-card-movements">
        <h3>Session exercises</h3>
        {plan.warmup && <p><strong>Warm-up</strong> {plan.warmup}</p>}
        <ol className="session-movement-list" aria-label="Session exercises">{plan.exercises.map(exercise => <li key={exercise.id}>
          <SessionMovement id={exercise.id} name={exercise.name}
            prescription={`${exercise.prescription} · ${exercise.duration}`} onOpen={() => onPreviewExercise(exercise)}/>
        </li>)}</ol>
        {!!plan.optionalExercises?.length && <>
          <h3>Optional accessories</h3>
          <ul className="session-movement-list" aria-label="Optional accessories">{plan.optionalExercises.map(exercise => <li key={exercise.id}>
            <SessionMovement id={exercise.id} name={exercise.name} prescription={exercise.prescription} onOpen={() => onPreviewExercise(exercise)}/>
          </li>)}</ul>
        </>}
        {plan.cooldown && <p><strong>Cooldown</strong> {plan.cooldown}</p>}
      </div>}
    </article>
  </section>
}
