import { useState } from 'react'
import { CalendarDays, Check, Clock3, Dumbbell, Play } from 'lucide-react'
import type { Exercise, WorkoutPlan } from './domain'
import { MovementIllustration } from './MovementIllustration'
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
  const [preview, setPreview] = useState(false)
  const plan = getPlan(day)
  const first = plan.exercises[0]
  const done = !!first && complete(plan.id)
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
          onClick={() => { selectDay(index); setPreview(false) }}>
          <span>{dayFormat.format(date)}</span><strong>{date.getDate()}</strong><small>{label}</small>
        </button>
      })}
    </div>
    <article className="settings-section workout-day-card">
      <div className="workout-card-heading">
        {first ? <button className="workout-thumb" aria-label={`Open guide for ${first.name}`} onClick={() => onPreviewExercise(first)}>
          <MovementIllustration id={first.id} name={first.name} compact/>
        </button> : <CalendarDays size={28}/>}
        <div><h2>{plan.title}</h2><p>{plan.focus}</p>
          {first && <div className="workout-card-facts"><span><Clock3 size={14}/>{plan.duration} min</span><span><Dumbbell size={14}/>{plan.exercises.length} exercises</span><span>{done ? <><Check size={14}/>Completed</> : plan.kind === 'strength' ? 'Prescribed strength' : 'Planned movement'}</span></div>}
        </div>
      </div>
      <div className="workout-card-actions">
        {first ? <>
          <button className="primary-button" disabled={done} onClick={() => onStart(plan.id)}><Play size={15}/>{done ? 'Completed' : 'Start'}</button>
          <button className="secondary-button" aria-expanded={preview} onClick={() => setPreview(value => !value)}>{preview ? 'Hide preview' : 'Preview'}</button>
          <button className="secondary-button" onClick={() => activeWeek ? onProgram(day) : onSettings()}>Edit</button>
        </> : <button className="secondary-button" onClick={onMobility}>Optional mobility</button>}
      </div>
      {preview && first && <div className="workout-card-preview">
        {plan.warmup && <p><strong>Warm-up</strong> {plan.warmup}</p>}
        <ol>{plan.exercises.map(exercise => <li key={exercise.id}>
          <button className="subtle-link" onClick={() => onPreviewExercise(exercise)}>{exercise.name}</button>
          <span>{exercise.prescription} · {exercise.duration}</span>
        </li>)}</ol>
        {!!plan.optionalExercises?.length && <details><summary>Optional accessories</summary>
          <ul>{plan.optionalExercises.map(exercise => <li key={exercise.id}><button className="subtle-link" onClick={() => onPreviewExercise(exercise)}>{exercise.name}</button> · {exercise.prescription}</li>)}</ul>
        </details>}
        {plan.cooldown && <p><strong>Cooldown</strong> {plan.cooldown}</p>}
      </div>}
    </article>
  </section>
}
