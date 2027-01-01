import { useEffect, useState } from 'react'
import { genderOptions, profileGender, type ProfileGender } from './privateProfile'
import { Check, Circle, Dumbbell, Plus, X } from 'lucide-react'
import { availableEquipment, splitOptions, sessionTypes, type SessionType, type TrainingSplit, equipmentOptions, exerciseLibrary, movementPatterns, validateTrainingProfile, type Equipment, type EquipmentItem, type TrainingGoal, type TrainingLocation, type LimitedArea, type TrainingPreferences, type TrainingLevel } from './training'

import { scheduleSessions, sessionNames, trainingDayNames } from './sessionPlanning'

const goalOptions: { id: TrainingGoal; label: string }[] = [
  { id:'strength',label:'Strength' }, { id:'muscle',label:'Muscle development' }, { id:'general',label:'General fitness' },
  { id:'mobility',label:'Mobility' }, { id:'balance',label:'Balance and coordination' }, { id:'cardio',label:'Cardiovascular fitness' },
  { id:'healthy-aging',label:'Healthy aging and independence' },
]
const dayOptions = trainingDayNames
const areaOptions: { id: LimitedArea; label: string }[] = [
  { id:'knees',label:'Knees' }, { id:'hips',label:'Hips' }, { id:'back',label:'Back' },
  { id:'shoulders',label:'Shoulders' }, { id:'ankles',label:'Ankles' }, { id:'wrists',label:'Wrists' },
]
const locationOptions: { id: TrainingLocation; label: string }[] = [
  { id:'home',label:'Home' }, { id:'gym',label:'Gym' }, { id:'outdoors',label:'Outdoors' }, { id:'mixed',label:'Mixed locations' },
]

export function TrainingSettings({ name, value, age, gender, editable, onSave, onDirtyChange, stage, setup = false }: {
  name: string
  value: TrainingPreferences
  age: number | null
  gender: ProfileGender | null
  editable: boolean
  onSave: (value: TrainingPreferences, age: number | null, gender: ProfileGender | null) => Promise<void>
  onDirtyChange: (dirty: boolean) => void
  stage: number
  setup?: boolean
}) {
  const [draft, setDraft] = useState(value)
  const [baseline, setBaseline] = useState(value)
  const [ageInput, setAgeInput] = useState(age === null ? '' : String(age))
  const [genderInput, setGenderInput] = useState(gender)
  const [itemName, setItemName] = useState('')
  const [itemType, setItemType] = useState<Equipment | 'other'>('dumbbells')
  const [levelReviewed, setLevelReviewed] = useState(!setup)
  const [timeReviewed, setTimeReviewed] = useState(!setup)
  const [bodyweightOnly, setBodyweightOnly] = useState(false)
  const [excludeChoice, setExcludeChoice] = useState('')
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const changedEntries = Object.entries(draft).filter(([key, next]) =>
    JSON.stringify(next) !== JSON.stringify(baseline[key as keyof TrainingPreferences]))
  const dirty = !!changedEntries.length || ageInput !== (age === null ? '' : String(age)) || genderInput !== gender ||
    !!itemName.trim() || (setup && (levelReviewed || timeReviewed || bodyweightOnly))
  useEffect(() => { onDirtyChange(dirty || busy); return () => onDirtyChange(false) }, [dirty, busy, onDirtyChange])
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
    if (itemName.trim()) { setStatus('Add the named equipment or clear its name before saving.'); return }
    const next = { ...value, ...Object.fromEntries(changedEntries) }
    const profileErrors = validateTrainingProfile(next)
    if (profileErrors.length) { setStatus(profileErrors[0]!); return }
    setBusy(true); setStatus('')
    try {
      await onSave(next, parsedAge, genderInput)
      setDraft(next); setBaseline(next)
      setAgeInput(parsedAge === null ? '' : String(parsedAge))
      setStatus('Training preferences saved.')
    }
    catch (error) { setStatus(error instanceof Error ? error.message : 'Could not save preferences.') }
    finally { setBusy(false) }
  }
  const available = availableEquipment(draft)
  const scheduleError = scheduleSessions(draft).error
  const setFrequency = (frequency: number) => {
    const preferred = [...draft.trainingDays]
    for (const day of [1,3,5,2,4,6,0]) if (preferred.length < frequency && !preferred.includes(day)) preferred.push(day)
    change({ ...draft, weeklyFrequency: frequency, trainingDays: preferred.slice(0, frequency) })
  }
  const toggleTrainingDay = (day: number) => {
    const trainingDays = draft.trainingDays.includes(day)
      ? draft.trainingDays.filter(item => item !== day)
      : draft.trainingDays.length < 5 ? [...draft.trainingDays, day] : draft.trainingDays
    change({ ...draft, trainingDays, weeklyFrequency: Math.max(1, trainingDays.length) })
  }
  return <section className={`settings-section training-settings ${setup ? 'setup-form' : ''}`}>
    <div className="eyebrow">{setup ? 'YOUR SETUP CHECKLIST' : `PERSONAL PROGRAM · STAGE ${stage + 1} OF 4`}</div>
    <h2>{setup ? 'Set up your training' : 'Training preferences'}</h2>
    <p>Choose the days and workouts that fit {name}’s schedule.</p>
    {setup && <div className="setup-checklist">
      {[
        { label: 'Age (optional)', done: !!ageInput },
        { label: 'Fitness level', done: levelReviewed },
        { label: 'Equipment', done: !!availableEquipment(draft).length || bodyweightOnly || !!draft.equipmentItems.length },
        { label: 'Session length', done: timeReviewed },
        { label: 'Training days', done: draft.trainingDays.length === draft.weeklyFrequency },
      ].map(item => <span key={item.label}>{item.done ? <Check size={14}/> : <Circle size={14}/>} {item.label}</span>)}
    </div>}
    {!editable && <p className="auth-message">Only this profile’s signed-in owner can edit its preferences.</p>}
    <fieldset disabled={!editable || busy}>
      <legend>Private profile</legend>
      <label>Age (optional, private)
        <input type="number" min="18" max="120" step="1" inputMode="numeric" value={ageInput} placeholder="Your age" onChange={e => { setAgeInput(e.target.value); setStatus('') }}/>
      </label>

      <label>Gender (optional, private)
        <select value={genderInput ?? ''} onChange={event => { setGenderInput(profileGender(event.target.value)); setStatus('') }}>
          <option value="">Choose an option</option>
          {Object.entries(genderOptions).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <small>Age and gender are optional. Your account keeps them private.</small>
    </fieldset>
    <fieldset disabled={!editable || busy}>
      <legend>Training plan</legend>
      <label>Current fitness level
        <select value={levelReviewed ? draft.level : ''} onChange={e => { setLevelReviewed(true); change({ ...draft, level: e.target.value as TrainingLevel }) }}>
          {!levelReviewed && <option value="" disabled>Choose your level</option>}
          <option value="starting">Starting or returning</option>
          <option value="regular">Regular activity</option>
          <option value="experienced">Experienced</option>
        </select>
      </label>
      <label>Primary training goal
        <select value={draft.primaryGoal} onChange={e => change({ ...draft, primaryGoal: e.target.value as TrainingGoal, secondaryGoals: draft.secondaryGoals.filter(g => g !== e.target.value) })}>
          {goalOptions.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
        </select>
      </label>
      <label>Training location
        <select value={draft.location} onChange={e => change({ ...draft, location: e.target.value as TrainingLocation })}>
          {locationOptions.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
        </select>
      </label>
      <label>Sessions per week
        <select value={draft.weeklyFrequency} onChange={e => setFrequency(Number(e.target.value))}>{[1,2,3,4,5].map(n => <option key={n} value={n}>{n} {n === 1 ? 'session' : 'sessions'}</option>)}</select>
      </label>
      <div className="training-days"><strong>Scheduled training days</strong><small>One session per checked day. Changing the weekly count adjusts this selection.</small>
        <div>{dayOptions.map((day, index) => <label className="training-check" key={day}><input type="checkbox" checked={draft.trainingDays.includes(index)} onChange={() => toggleTrainingDay(index)}/>{day}</label>)}</div>
      </div>
      <label>Workout split
        <select value={draft.split ?? 'auto'} onChange={e => change({ ...draft, split:e.target.value as TrainingSplit })}>
          {Object.entries(splitOptions).map(([id,label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      <small>Leave a day between full-body sessions. Upper / lower alternates muscle groups for recovery.</small>
      {draft.split === 'custom' && draft.trainingDays.map(day => <label key={day}>{dayOptions[day]} session
        <select value={draft.customDays?.[day] ?? ''} onChange={e => change({ ...draft, customDays:{ ...draft.customDays, [day]:e.target.value as SessionType } })}>
          <option value="">Choose a session</option>
          {sessionTypes.map(type => <option key={type} value={type}>{sessionNames[type]}</option>)}
        </select>
      </label>)}
      {scheduleError && <p className="program-warning" role="status">{scheduleError}</p>}
      <label>Preferred session length
        <select value={timeReviewed ? draft.minutes : ''} onChange={e => { setTimeReviewed(true); change({ ...draft, minutes: Number(e.target.value) }) }}>
          {!timeReviewed && <option value="" disabled>Choose a length (30 min suggested)</option>}
          {Array.from({ length: 11 }, (_, i) => 10 + i * 5).map(minutes => <option key={minutes} value={minutes}>{minutes} minutes</option>)}
        </select>
      </label>
      <div className="equipment-options"><strong>Equipment available</strong><small>Bodyweight, a wall and a sturdy chair are included. Your training preferences stay private.</small>
        {setup && <label><input type="checkbox" checked={bodyweightOnly && !available.length && !draft.equipmentItems.length} disabled={!!available.length || !!draft.equipmentItems.length} onChange={e => {
          setBodyweightOnly(e.target.checked); setStatus('')
        }}/> Bodyweight only for now</label>}
        {equipmentOptions.map(item => <label key={item.id}><input type="checkbox" checked={draft.equipment.includes(item.id)} onChange={() => toggleEquipment(item.id)}/> {item.label}</label>)}
      </div>
      <details className="custom-equipment"><summary>Manage named equipment</summary>
        <small>Use a name you’ll recognize in training settings.</small>
        <label>Equipment name<input value={itemName} maxLength={80} placeholder="e.g. Bowflex 552" onChange={e => setItemName(e.target.value)}/></label>
        <label>Equipment type<select value={itemType} onChange={e => setItemType(e.target.value as Equipment | 'other')}>
          {equipmentOptions.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
          <option value="other">Other (record only)</option>
        </select></label>
        <button type="button" className="secondary-button" disabled={!itemName.trim()} onClick={addItem}><Plus size={15}/> Add equipment</button>
        {draft.equipmentItems.map(item => <div className="equipment-item" key={item.id}><span>{item.name} · {equipmentOptions.find(e => e.id === item.type)?.label ?? 'Other'}</span><button type="button" className="icon-button" aria-label={`Remove ${item.name}`} onClick={() => change({ ...draft, equipmentItems: draft.equipmentItems.filter(e => e.id !== item.id) })}><X size={15}/></button></div>)}
        <small>Other items are saved for reference.</small>
      </details>
      <details className="training-advanced"><summary>Advanced training preferences</summary>
      <details><summary>Secondary goals</summary>{goalOptions.filter(option => option.id !== draft.primaryGoal).map(option => <label className="training-check" key={option.id}>
        <input type="checkbox" checked={draft.secondaryGoals.includes(option.id)} onChange={e => change({ ...draft, secondaryGoals: e.target.checked ? [...draft.secondaryGoals, option.id] : draft.secondaryGoals.filter(g => g !== option.id) })}/>{option.label}
      </label>)}</details>
      <details><summary>Movement limitations</summary><small>Exclude patterns that are currently unsuitable for you. You can change this any time.</small>
        {movementPatterns.map(pattern => <label className="training-check" key={pattern}><input type="checkbox" checked={draft.limitedPatterns.includes(pattern)} onChange={e => change({ ...draft, limitedPatterns: e.target.checked ? [...draft.limitedPatterns, pattern] : draft.limitedPatterns.filter(p => p !== pattern) })}/> {pattern.replace(/-/g, ' ')}</label>)}
        <strong className="training-subhead">Areas to protect</strong><small>Select areas you want the planner to leave out. This does not diagnose or treat a condition.</small>
        {areaOptions.map(area => <label className="training-check" key={area.id}><input type="checkbox" checked={draft.limitedAreas.includes(area.id)} onChange={e => change({ ...draft, limitedAreas: e.target.checked ? [...draft.limitedAreas, area.id] : draft.limitedAreas.filter(a => a !== area.id) })}/>{area.label}</label>)}
      </details>
      <label className="training-check pain-report"><input type="checkbox" checked={draft.painReported} onChange={e => change({ ...draft, painReported: e.target.checked })}/> I currently have pain or a significant movement limitation</label>
      {draft.painReported && <p className="pain-program-note" role="status">Program generation is paused while this is selected. Fitogether does not prescribe exercises to treat pain. Consider guidance from a qualified professional.</p>}
      <details><summary>Preferred movement patterns</summary><small>These patterns receive priority when several suitable exercises fit your goal.</small>
        {movementPatterns.map(pattern => <label className="training-check" key={pattern}><input type="checkbox" checked={draft.preferredPatterns.includes(pattern)} onChange={e => change({ ...draft, preferredPatterns: e.target.checked ? [...draft.preferredPatterns, pattern] : draft.preferredPatterns.filter(p => p !== pattern) })}/>{pattern.replace(/-/g, ' ')}</label>)}
      </details>
      <details><summary>Exercises to avoid</summary><label>Choose an exercise
        <select value={excludeChoice} onChange={e => setExcludeChoice(e.target.value)}><option value="">Choose an exercise</option>{exerciseLibrary.filter(e => !draft.excludedExerciseIds.includes(e.id)).map(e => <option key={e.id} value={e.id}>{e.name}</option>)}</select>
      </label><button type="button" className="secondary-button" disabled={!excludeChoice} onClick={() => { change({ ...draft, excludedExerciseIds: [...draft.excludedExerciseIds, excludeChoice] }); setExcludeChoice('') }}>Add to avoid list</button>
        {draft.excludedExerciseIds.map(id => { const exercise = exerciseLibrary.find(e => e.id === id); return exercise ? <div className="equipment-item" key={id}><span>{exercise.name}</span><button type="button" className="icon-button" aria-label={`Remove ${exercise.name} from avoid list`} onClick={() => change({ ...draft, excludedExerciseIds: draft.excludedExerciseIds.filter(item => item !== id) })}><X size={15}/></button></div> : null })}
      </details>
      </details>
      <div className="training-save">
        <p role="status" className="training-status">{status || (dirty ? 'Unsaved changes' : setup ? 'Finish setup to save these preferences.' : 'Preferences saved')}</p>
        <button className="primary-button" type="button" disabled={!setup && !dirty} onClick={() => void save()}><Dumbbell size={16}/> {busy ? 'Saving…' : setup ? 'Finish setup' : 'Save preferences'}</button>
      </div>
    </fieldset>

  </section>
}
