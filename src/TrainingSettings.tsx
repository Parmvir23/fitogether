import { useState } from 'react'
import { Check, Circle, Dumbbell, Plus, X } from 'lucide-react'
import { availableEquipment, equipmentOptions, movementPatterns, type BarAbility, type Equipment, type EquipmentItem, type TrainingPreferences, type TrainingLevel } from './training'

export function TrainingSettings({ name, value, age, editable, onSave, stage, setup = false }: {
  name: string
  value: TrainingPreferences
  age: number | null
  editable: boolean
  onSave: (value: TrainingPreferences, age: number | null) => Promise<void>
  stage: number
  setup?: boolean
}) {
  const [draft, setDraft] = useState(value)
  const [ageInput, setAgeInput] = useState(age === null ? '' : String(age))
  const [itemName, setItemName] = useState('')
  const [itemType, setItemType] = useState<Equipment | 'other'>('dumbbells')
  const [levelReviewed, setLevelReviewed] = useState(!setup)
  const [timeReviewed, setTimeReviewed] = useState(!setup)
  const [bodyweightOnly, setBodyweightOnly] = useState(false)
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const change = (next: TrainingPreferences) => { setDraft(next); setStatus('') }
  const toggleEquipment = (id: Equipment) => {
    setBodyweightOnly(false)
    change({ ...draft, equipment: draft.equipment.includes(id) ? draft.equipment.filter(e => e !== id) : [...draft.equipment, id] })
  }
  const addItem = () => {
    const name = itemName.trim().slice(0, 80)
    if (!name) return
    setBodyweightOnly(false)
    const item: EquipmentItem = { id: crypto.randomUUID(), name, type: itemType }
    change({ ...draft, equipmentItems: [...draft.equipmentItems, item] })
    setItemName('')
  }
  const save = async () => {
    if (setup && (!levelReviewed || !timeReviewed || (!availableEquipment(draft).length && !bodyweightOnly && !draft.equipmentItems.length))) {
      setStatus('Choose a fitness level, session length and equipment or bodyweight only.'); return
    }
    const parsedAge = ageInput.trim() === '' ? null : Number(ageInput)
    if (parsedAge !== null && (!Number.isInteger(parsedAge) || parsedAge < 18 || parsedAge > 120)) {
      setStatus('Enter an age between 18 and 120, or leave it blank.'); return
    }
    setBusy(true); setStatus('')
    try { await onSave(draft, parsedAge); setStatus('Training preferences saved.') }
    catch (error) { setStatus(error instanceof Error ? error.message : 'Could not save preferences.') }
    finally { setBusy(false) }
  }
  const available = availableEquipment(draft)
  return <section className={`settings-section training-settings ${setup ? 'setup-form' : ''}`}>
    <div className="eyebrow">{setup ? 'YOUR SETUP CHECKLIST' : `PERSONAL PROGRAM · STAGE ${stage + 1} OF 4`}</div>
    <h2>{setup ? 'Set up your training' : 'Training preferences'}</h2>
    <p>Set up {name}’s weekly plan. You can change these choices any time.</p>
    {setup && <div className="setup-checklist">
      {[
        { label: 'Age (optional)', done: !!ageInput },
        { label: 'Fitness level', done: levelReviewed },
        { label: 'Equipment', done: !!availableEquipment(draft).length || bodyweightOnly || !!draft.equipmentItems.length },
        { label: 'Session length', done: timeReviewed },
      ].map(item => <span key={item.label}>{item.done ? <Check size={14}/> : <Circle size={14}/>} {item.label}</span>)}
    </div>}
    {!editable && <p className="auth-message">Only this profile’s signed-in owner can edit its preferences.</p>}
    <fieldset disabled={!editable || busy}>
      <legend>Profile details</legend>
      <label>Age (optional, private)
        <input type="number" min="18" max="120" step="1" inputMode="numeric" value={ageInput} placeholder="Your age" onChange={e => { setAgeInput(e.target.value); setStatus('') }}/>
      </label>
      <small>Age is optional and does not set difficulty. When signed in, only your account can read it. Local preview stores it on this device.</small>
      <label>Current fitness level
        <select value={levelReviewed ? draft.level : ''} onChange={e => { setLevelReviewed(true); change({ ...draft, level: e.target.value as TrainingLevel }) }}>
          {!levelReviewed && <option value="" disabled>Choose your level</option>}
          <option value="starting">Starting or returning</option>
          <option value="regular">Regular activity</option>
          <option value="experienced">Experienced</option>
        </select>
      </label>
      <label>Training goal
        <select value={draft.goal} onChange={e => change({ ...draft, goal: e.target.value as TrainingPreferences['goal'] })}>
          <option value="balanced">Balanced fitness</option><option value="strength">Strength</option><option value="mobility">Mobility</option><option value="conditioning">Conditioning</option>
        </select>
      </label>
      <details><summary>Movement limitations</summary><small>Exclude patterns that are currently unsuitable for you. You can change this any time.</small>
        {movementPatterns.map(pattern => <label className="training-check" key={pattern}><input type="checkbox" checked={draft.limitedPatterns.includes(pattern)} onChange={e => change({ ...draft, limitedPatterns: e.target.checked ? [...draft.limitedPatterns, pattern] : draft.limitedPatterns.filter(p => p !== pattern) })}/> {pattern.replace(/-/g, ' ')}</label>)}
      </details>
      <label>Preferred session length
        <select value={timeReviewed ? draft.minutes : ''} onChange={e => { setTimeReviewed(true); change({ ...draft, minutes: Number(e.target.value) }) }}>
          {!timeReviewed && <option value="" disabled>Choose a length (30 min suggested)</option>}
          {Array.from({ length: 11 }, (_, i) => 10 + i * 5).map(minutes => <option key={minutes} value={minutes}>{minutes} minutes</option>)}
        </select>
      </label>
      <div className="equipment-options"><strong>Equipment available</strong><small>Select what you have. Bodyweight, a wall and a sturdy chair are assumed. Your training preferences are private.</small>
        {setup && <label><input type="checkbox" checked={bodyweightOnly && !available.length && !draft.equipmentItems.length} disabled={!!available.length || !!draft.equipmentItems.length} onChange={e => {
          setBodyweightOnly(e.target.checked); setStatus('')
        }}/> Bodyweight only for now</label>}
        {equipmentOptions.map(item => <label key={item.id}><input type="checkbox" checked={draft.equipment.includes(item.id)} onChange={() => toggleEquipment(item.id)}/> {item.label}</label>)}
      </div>
      <div className="custom-equipment">
        <strong>Add named equipment</strong><small>For example, add “Bowflex 552” as dumbbells. For a Bowflex or other home gym, select each cable station you actually have above.</small>
        <label>Equipment name<input value={itemName} maxLength={80} placeholder="e.g. Bowflex 552" onChange={e => setItemName(e.target.value)}/></label>
        <label>Equipment type<select value={itemType} onChange={e => setItemType(e.target.value as Equipment | 'other')}>
          {equipmentOptions.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
          <option value="other">Other (record only)</option>
        </select></label>
        <button type="button" className="secondary-button" disabled={!itemName.trim()} onClick={addItem}><Plus size={15}/> Add equipment</button>
        {draft.equipmentItems.map(item => <div className="equipment-item" key={item.id}><span>{item.name} · {equipmentOptions.find(e => e.id === item.type)?.label ?? 'Other'}</span><button type="button" className="icon-button" aria-label={`Remove ${item.name}`} onClick={() => change({ ...draft, equipmentItems: draft.equipmentItems.filter(e => e.id !== item.id) })}><X size={15}/></button></div>)}
        <small>Other items are saved for reference and do not change the plan.</small>
      </div>
      {available.includes('pullup-bar') && <label>Comfortable with a secure pull-up bar
        <select value={draft.barAbility} onChange={e => change({ ...draft, barAbility: e.target.value as BarAbility })}>
          <option value="none">Not using it yet</option><option value="hang">Supported hangs only</option><option value="pullups">At least 3 controlled pull-ups</option>
        </select>
      </label>}
      <label className="training-check"><input type="checkbox" checked={draft.impact} onChange={e => change({ ...draft, impact: e.target.checked })}/> Include jumping when a rope is available</label>
      <label className="training-check"><input type="checkbox" checked={draft.power} onChange={e => change({ ...draft, power: e.target.checked })}/> Include quick chair stands when ready</label>
      <label className="training-check"><input type="checkbox" checked={draft.hiit} onChange={e => change({ ...draft, hiit: e.target.checked })}/> Include HIIT (vigorous intervals) when ready</label>
      <small>Start with conversational intervals. Vigorous intervals also require two controlled, comfortable sessions of the selected conditioning movements.</small>
      <button className="primary-button" type="button" onClick={() => void save()}><Dumbbell size={16}/> {busy ? 'Saving…' : setup ? 'Finish setup' : 'Save preferences'}</button>
    </fieldset>
    {status && <p role="status" className="training-status"><Check size={15}/> {status}</p>}
    <p className="training-explanation">After a week with at least two strength training days rated 6/10 or easier and no discomfort, the next week adds a small amount of work. Discomfort holds or reduces the stage.</p>
  </section>
}
