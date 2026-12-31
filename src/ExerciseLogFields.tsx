import { useState } from 'react'
import { TimedSetControl } from './TimedSetControl'
import { blankSet, describeSet, setError, targetAchievement, type MovementResult, type SetResult } from './workoutPerformance'

const resistanceLabels = { bodyweight:'Bodyweight', weight:'Weight', band:'Resistance band', assisted:'Assisted' } as const
const unitLabels = { reps:'Reps', seconds:'Seconds', steps:'Steps', metres:'Metres' } as const
const number = (value: string) => value === '' ? undefined : Number(value)

export function ExerciseLogFields({ movement, onChange, onRest }: {
  movement: MovementResult; onChange: (movement: MovementResult) => void; onRest: (movement: MovementResult) => void
}) {
  const {sets,target} = movement
  const [selected, select] = useState<number | undefined>(sets.find(set => set.status === 'pending')?.slot ?? sets[0]?.slot)
  const [side, setSide] = useState<'left' | 'right'>('left')
  const [editing, setEditing] = useState(false)
  const [error, setErrorMessage] = useState('')
  const set = sets.find(item => item.slot === selected)
  const timedSeconds = set?.unit === 'seconds' && target.unit === 'seconds' ? target.min : undefined
  const visible = sets.filter(item => item.status !== 'removed')
  const update = (patch: Partial<SetResult>) => {
    if (!set) return
    setErrorMessage('')
    onChange({...movement,resolved:false,sets:sets.map(item => item.slot === set.slot ? {...item,...patch,status:'pending'} : item)})
  }
  const status = (next: SetResult['status']) => {
    if (!set) return
    const invalid = next === 'completed' ? setError(set,target) : undefined
    if (invalid) {setErrorMessage(invalid); return}
    const result = {...movement,resolved:false,sets:sets.map(item => item.slot === set.slot ? {...item,status:next} : item)}
    if (next === 'completed') onRest(result)
    else onChange(result)
    setEditing(false)
    setSide('left')
    setErrorMessage('')
    if (next === 'completed') {
      select(visible.find(item => item.slot > set.slot && item.status === 'pending')?.slot ?? visible.find(item => item.slot !== set.slot && item.status === 'pending')?.slot ?? set.slot)
    } else if (next === 'removed') {
      select(visible.find(item => item.slot !== set.slot)?.slot)
    }
  }
  return <section className="workout-sets" aria-label="Actual sets">
    <div className="set-toolbar"><h4>Actual sets</h4><button className="secondary-button" type="button" disabled={sets.length >= 60} onClick={() => {
      const slot = Math.max(0,...sets.map(item => item.slot)) + 1
      const last = [...sets].reverse().find(item => item.status === 'completed')
      onChange({...movement,resolved:false,sets:[...sets,blankSet(target,slot,false,last)]})
      select(slot); setEditing(false); setErrorMessage('')
    }}>Add set</button></div>
    <div className="set-pills" aria-label="Choose a set">
      {visible.map(item => <button type="button" key={item.slot} aria-pressed={item.slot === selected}
        onClick={() => { select(item.slot); setSide('left'); setEditing(false); setErrorMessage('') }}>
        Set {item.slot}{item.status !== 'pending' && ` · ${item.status === 'completed' ? 'Done' : 'Skipped'}`}
      </button>)}
    </div>
    {set && (set.status === 'pending' || editing) ? <div className="set-editor">
      <div className="set-inputs">
        {movement.exercise.id === 'suitcase-carry' && <label>Carry unit<select value={set.unit} onChange={event => update({unit:event.target.value as SetResult['unit'],amount:undefined,right:undefined})}>
          <option value="steps">Steps</option><option value="seconds">Seconds</option><option value="metres">Metres</option>
        </select></label>}
        <label>{target.perSide ? 'Left ' : ''}{unitLabels[set.unit]}<input inputMode={set.unit === 'metres' ? 'decimal' : 'numeric'} type="number" min="0" step={set.unit === 'metres' ? 'any' : '1'}
          value={set.amount ?? ''} onChange={event => update({amount:number(event.target.value)})}/></label>
        {target.perSide && <label>Right {unitLabels[set.unit]}<input type="number" inputMode={set.unit === 'metres' ? 'decimal' : 'numeric'} min="0" step={set.unit === 'metres' ? 'any' : '1'}
          value={set.right ?? ''} onChange={event => update({right:number(event.target.value)})}/></label>}
        <label>Resistance<select value={set.resistance} onChange={event => update({resistance:event.target.value as SetResult['resistance'], weight:undefined,implements:undefined,band:undefined})}>
          {Object.entries(resistanceLabels).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
        </select></label>
        {set.resistance === 'weight' && <>
          <label>Weight per implement<input type="number" min="0" step="any" inputMode="decimal" value={set.weight ?? ''} onChange={event => update({weight:number(event.target.value)})}/></label>
          <label>Implements used together<select value={set.implements === 1 || set.implements === 2 ? set.implements : ''} onChange={event => update({implements:event.target.value === '2' ? 2 : event.target.value === '1' ? 1 : undefined})}>
            <option value="">Unspecified</option><option value="1">One</option><option value="2">Two matching weights</option>
          </select></label>
          <label>Weight unit<select value={set.weightUnit} onChange={event => update({weightUnit:event.target.value as SetResult['weightUnit'],weight:undefined})}><option>lb</option><option>kg</option></select></label>
        </>}
        {set.resistance === 'band' && <label>Band / tension<input maxLength={40} value={set.band ?? ''} onChange={event => update({band:event.target.value})}/></label>}
      </div>
      {!!timedSeconds && <>
        {target.perSide && <label>Timer side<select value={side} onChange={event => setSide(event.target.value as 'left' | 'right')}>
          <option value="left">Left</option><option value="right">Right</option>
        </select></label>}
        <TimedSetControl key={set.slot + side} seconds={timedSeconds}
          label={target.perSide ? side === 'left' ? 'Left side' : 'Right side' : 'Set timer'}
          onRecord={actual => update(side === 'left' ? { amount: actual } : { right: actual })}/>
      </>}
      <details className="set-feedback"><summary>Set feedback (optional)</summary>
        <div className="set-inputs">
          <label>Effort (1–10)<input type="number" inputMode="numeric" min="1" max="10" value={set.effort ?? ''} onChange={event => update({effort:number(event.target.value)})}/></label>
          <label>Reps in reserve<input type="number" inputMode="numeric" min="0" max="10" value={set.rir ?? ''} onChange={event => update({rir:number(event.target.value)})}/></label>
          <label>Sensation<select value={set.sensation ?? ''} onChange={event => update({sensation:(event.target.value || undefined) as SetResult['sensation']})}>
            <option value="">Unreported</option><option value="none">No pain or discomfort</option><option value="discomfort">Discomfort</option><option value="pain">Pain</option>
          </select></label>
          <label>Movement control<select value={set.controlled === undefined ? '' : String(set.controlled)} onChange={event => update({controlled:event.target.value ? event.target.value === 'true' : undefined})}>
            <option value="">Unreported</option><option value="true">Controlled</option><option value="false">Lost control</option>
          </select></label>
        </div>
      </details>
      {set.sensation === 'pain' && <p role="status">Stop this movement if it hurts. You can skip the rest of its sets.</p>}
      {error && <p className="appearance-error" role="alert">{error}</p>}
      <div className="set-toolbar">
        <button className="primary-button" type="button" onClick={() => status('completed')}>Complete set</button>
        <button className="secondary-button" type="button" onClick={() => status('skipped')}>Skip set</button>
        <button className="subtle-link" type="button" onClick={() => status('removed')}>Remove set</button>
      </div>
    </div> : set && <div className="set-toolbar">
      <span>{set.status === 'completed' ? `${describeSet(set,target)} · ${targetAchievement(set,target) === 'met' ? 'Target met' : targetAchievement(set,target) === 'below' ? 'Below target' : 'Completed'}` : 'Set skipped'}</span>
      <button className="secondary-button" onClick={() => setEditing(true)}>Edit set</button>
      <button className="subtle-link" onClick={() => status('removed')}>Remove set</button>
    </div>}
    {sets.some(item => item.status === 'removed') && <details><summary>Removed sets</summary>
      {sets.filter(item => item.status === 'removed').map(item => <button key={item.slot} className="subtle-link" onClick={() => {
        onChange({...movement,resolved:false,sets:sets.map(row => row.slot === item.slot ? {...row,status:'pending'} : row)})
        select(item.slot); setSide('left'); setEditing(false); setErrorMessage('')
      }}>Restore set {item.slot}</button>)}
    </details>}
  </section>
}
