import { useState } from 'react'
import type { Exercise, WorkoutLog } from './domain'
import { alternativesFor, exerciseLibrary, type ExerciseRule, type TrainingPreferences } from './training'

export function ExerciseActions({ exercise, prefs, logs, onSave, onSkip }: {
  exercise: Exercise; prefs: TrainingPreferences; logs: WorkoutLog[]
  onSave: (prefs: TrainingPreferences) => Promise<void>; onSkip?: () => void
}) {
  const rule = prefs.exerciseRules[exercise.id] ?? {}
  const [reason, setReason] = useState(rule.reason ?? '')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const options = alternativesFor(exercise, { ...prefs, exerciseRules: { ...prefs.exerciseRules, [exercise.id]: { ...rule, excluded: false } } }, 0, [], logs)
  const save = async (change: Partial<ExerciseRule>) => {
    setBusy(true); setMessage('')
    try {
      await onSave({ ...prefs, exerciseRules: { ...prefs.exerciseRules, [exercise.id]: { ...rule, ...change } } })
      setMessage('Preference saved.')
    } catch (e) { setMessage(e instanceof Error ? e.message : 'Could not save preference.') }
    finally { setBusy(false) }
  }
  return <details className="exercise-actions">
    <summary>Adapt this exercise</summary>
    <div className="action-fields">
      <button className="secondary-button" disabled={busy} onClick={() => void save({ favorite: !rule.favorite })}>{rule.favorite ? 'Remove favorite' : 'Mark favorite'}</button>
      {onSkip && <button className="secondary-button" onClick={onSkip}>Skip for today</button>}
      <label>Reason (optional)<select value={reason} onChange={e => setReason(e.target.value)}>
        <option value="">Choose a reason</option>{['Too difficult','Too easy','Causes discomfort','Equipment unavailable','Personal preference','Other'].map(r => <option key={r}>{r}</option>)}
      </select></label>
      <button className="secondary-button" disabled={busy} onClick={() => void save({ excluded: !rule.excluded, reason: rule.excluded ? undefined : reason })}>{rule.excluded ? 'Restore to future workouts' : 'Exclude from future workouts'}</button>
      <label>Preferred replacement for future sessions<select disabled={busy} value={rule.replacementId ?? ''} onChange={e => void save({ replacementId: e.target.value || undefined })}>
        <option value="">Automatic</option>{options.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
      </select></label>
      {!options.length && <small>No compatible replacement is currently available.</small>}
      {['advanced','expert'].includes(exercise.details?.difficulty ?? '') && <label><input type="checkbox" disabled={busy} checked={!!rule.ready} onChange={e => void save({ ready: e.target.checked })}/> I am comfortable trying this once prerequisites are logged.</label>}
      {!!rule.replacementId && <small>Replacement: {exerciseLibrary.find(e => e.id === rule.replacementId)?.name ?? 'Unavailable'}</small>}
      {message && <small role="status">{message}</small>}
    </div>
  </details>
}
