import type { Exercise, PerformanceEntry } from './domain'

export function ExerciseLogFields({ exercise, entry, previous, onChange }: {
  exercise: Exercise
  entry?: PerformanceEntry
  previous?: PerformanceEntry
  onChange: (entry: PerformanceEntry) => void
}) {
  const unit = exercise.trackingUnit ?? 'reps'
  const current: PerformanceEntry = entry ?? { exerciseId: exercise.id, unit, weightUnit: 'lb' }
  const number = (value: string) => value === '' ? undefined : Math.max(0, Number(value))
  return <details className="exercise-log-fields">
    <summary>Log sets, {unit === 'reps' ? 'reps' : 'time'} &amp; load (optional)</summary>
    <small>Private to your profile. Enter the amount per set or interval.</small>
    {previous && <p className="previous-performance">Last time: {previous.sets ?? '—'} sets · {previous.amount ?? '—'} {previous.unit}{previous.weight !== undefined ? ` · ${previous.weight} ${previous.weightUnit}` : ''}</p>}
    <div className="log-input-grid">
      <label>Sets / rounds<input type="number" min="1" max="30" value={current.sets ?? ''} onChange={e => onChange({ ...current, sets: number(e.target.value) })}/></label>
      <label>{unit === 'reps' ? 'Reps' : 'Seconds'} per set<input type="number" min="1" max="999" value={current.amount ?? ''} onChange={e => onChange({ ...current, amount: number(e.target.value) })}/></label>
      <label>Load<input type="number" min="0" step="0.5" value={current.weight ?? ''} onChange={e => onChange({ ...current, weight: number(e.target.value) })}/></label>
      <label>Load unit<select value={current.weightUnit} onChange={e => onChange({ ...current, weightUnit: e.target.value as 'lb' | 'kg' })}><option value="lb">lb</option><option value="kg">kg</option></select></label>
    </div>
    <label><input type="checkbox" checked={!!current.supported} onChange={e => onChange({ ...current, supported: e.target.checked })}/> Used support</label>
  </details>
}
