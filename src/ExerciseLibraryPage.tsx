import { useState } from 'react'
import type { Exercise, WorkoutLog } from './domain'
import { availableEquipment, equipmentOptions, exerciseLibrary, movementPatterns, type TrainingPreferences } from './training'
import { ExerciseActions } from './ExerciseActions'
import { SuggestionsPanel } from './SuggestionsPanel'
import { hasIllustration, MovementIllustration } from './MovementIllustration'
import { exerciseDemo } from './exerciseMedia'

export function ExerciseLibraryPage({ prefs, logs, onSave, onOpen, cloud }: {
  prefs: TrainingPreferences; logs: WorkoutLog[]; onSave: (p: TrainingPreferences) => Promise<void>
  onOpen: (e: Exercise) => void; cloud: boolean
}) {
  const [query, setQuery] = useState('')
  const [pattern, setPattern] = useState('')
  const [muscle, setMuscle] = useState('')
  const [difficulty, setDifficulty] = useState('')
  const [equipment, setEquipment] = useState('')
  const [objective, setObjective] = useState('')
  const [collection, setCollection] = useState('')
  const [area, setArea] = useState('')
  const muscles = [...new Set(exerciseLibrary.flatMap(e => [...(e.details?.primaryMuscles ?? []), ...(e.details?.secondaryMuscles ?? [])]))].sort()
  const results = exerciseLibrary.filter(e => {
    const d = e.details!
    return [e.name, e.focus, ...d.aliases].join(' ').toLowerCase().includes(query.toLowerCase().trim()) &&
      (!pattern || d.pattern === pattern) && (!muscle || [...d.primaryMuscles, ...d.secondaryMuscles].includes(muscle)) &&
      (!difficulty || d.difficulty === difficulty) &&
      (!equipment || (equipment === 'available' ? e.requires.every(r => availableEquipment(prefs).includes(r)) : e.requires.includes(equipment as typeof e.requires[number]))) &&
      (!objective || d.objectives.includes(objective)) && (!area || d.objectives.includes('core stability')) &&
      (!collection || (collection === 'favorites' ? prefs.exerciseRules[e.id]?.favorite : prefs.exerciseRules[e.id]?.excluded))
  })
  const filter = (label: string, value: string, set: (v: string) => void, values: { value: string; label: string }[]) =>
    <label>{label}<select value={value} onChange={e => set(e.target.value)}><option value="">All</option>{values.map(v => <option key={v.value} value={v.value}>{v.label}</option>)}</select></label>
  const words = (items: string[]) => items.map(value => ({ value, label: value.replace(/-/g, ' ') }))
  return <>
    <div className="welcome-row"><div><div className="eyebrow">MOVE WITH CONFIDENCE</div><h1>Exercise library<span>.</span></h1><p className="lead">Explore technique, variations and your personal preferences.</p></div></div>
    <section className="library-toolbar">
      <label>Search exercises<input value={query} onChange={e => setQuery(e.target.value)} placeholder="Name, alias or muscle"/></label>
      <div className="library-filters">
        {filter('Movement pattern', pattern, setPattern, words(movementPatterns))}
        {filter('Muscle group', muscle, setMuscle, words(muscles))}
        {filter('Difficulty', difficulty, setDifficulty, words(['beginner','intermediate','advanced','expert']))}
        {filter('Equipment', equipment, setEquipment, [{ value: 'available', label: 'My available equipment' }, ...equipmentOptions.map(e => ({ value: e.id, label: e.label }))])}
        {filter('Objective', objective, setObjective, words([...new Set(exerciseLibrary.flatMap(e => e.details?.objectives ?? []))]))}
        {filter('Training area', area, setArea, [{ value: 'core', label: 'Abs / Core' }])}
        {filter('Collection', collection, setCollection, [{ value: 'favorites', label: 'Favorites' }, { value: 'excluded', label: 'Excluded' }])}
      </div>
    </section>
    <p role="status">{results.length} movements</p>
    <div className="exercise-grid">{results.map(e => <article className="exercise-card" key={e.id}>
      <button className="exercise-art" onClick={() => onOpen(e)} aria-label={'Open guide for ' + e.name}>
        {hasIllustration(e.id) ? <MovementIllustration id={e.id} name={e.name}/> : e.demoUrl ? <span className="reference-art">Open demonstration guide</span> : <span className="exercise-art-frames single-frame"><img src={exerciseDemo(e).start} alt="" loading="lazy"/></span>}
        <span className="exercise-art-hint">View movement</span>
      </button>
      <div className="exercise-card-copy"><div className="exercise-subtitle">{e.details?.pattern.replace(/-/g, ' ')} · {e.details?.difficulty}</div><h2>{e.name}</h2><p>{e.cue}</p>
        <div className="exercise-prescription"><span>{e.prescription}</span><span>{e.equipment}</span></div>
        <details><summary>Technique and progression</summary>
          <ol>{e.details?.steps.map(s => <li key={s}>{s}</li>)}</ol><p>{e.details?.breathing}</p><p><strong>Common mistake:</strong> {e.details?.mistakes.join(' ')}</p>
          <p><strong>Easier:</strong> {e.easier}</p><p><strong>Progress:</strong> {e.harder}</p><p>{e.details?.safety}</p>
          {!!e.details?.progressions.length && <p>Related progression: {e.details.progressions.map(id => exerciseLibrary.find(x => x.id === id)?.name).filter(Boolean).join(', ')}</p>}
        </details>
        <ExerciseActions exercise={e} prefs={prefs} logs={logs} onSave={onSave}/>
      </div>
    </article>)}</div>
    {!results.length && <p>No movements match these filters.</p>}
    <SuggestionsPanel cloud={cloud}/>
  </>
}
