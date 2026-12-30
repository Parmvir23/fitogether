import { useState } from 'react'
import { Activity, Box, Dumbbell, Search } from 'lucide-react'
import { catalog, type CatalogItem } from './catalog'
import type { WorkoutLog } from './domain'
import { availableEquipment, type TrainingPreferences } from './training'
import { ExerciseActions } from './ExerciseActions'
import { SuggestionsPanel } from './SuggestionsPanel'
import { exerciseFrames } from './exerciseMedia'
import './library.css'

const pageSize = 24
const unique = (items: string[]) => [...new Set(items.map(s => s.toLowerCase()))].sort()
const muscles = (item: CatalogItem) => [...item.primary, ...item.secondary].filter(Boolean)
const requirements = (e: CatalogItem) => e.equipment
const options = {
  equipment: unique(catalog.flatMap(requirements)),
  muscle: unique(catalog.flatMap(muscles)),
  difficulty: unique(catalog.flatMap(e => e.difficulty ?? [])),
  category: unique(catalog.flatMap(e => e.category ?? [])),
  pattern: unique(catalog.flatMap(e => e.movementPattern ?? [])),
  goal: unique(catalog.flatMap(e => e.goals)),
}
const empty = { query:'', equipment:'', muscle:'', difficulty:'', category:'', pattern:'', goal:'', collection:'' }
const has = (items: string[], value: string) => !value || items.some(s => s.toLowerCase() === value)
const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

export function ExerciseLibraryPage({ prefs, logs, onSave, onOpen, cloud }: {
  prefs: TrainingPreferences; logs: WorkoutLog[]; onSave: (p: TrainingPreferences) => Promise<void>
  onOpen: (e: CatalogItem) => void; cloud: boolean
}) {
  const [three, setThree] = useState(false)
  const [filters, setFilters] = useState(empty)
  const [page, setPage] = useState(0)
  const equipment = availableEquipment(prefs)
  const query = normalize(filters.query)
  const results = catalog.filter(item => {
    const local = item.local
    if (three && !item.demonstration) return false
    if (filters.collection === 'workouts' && !item.eligible) return false
    if (filters.collection === 'available' && (!item.eligible || !local?.requires.every(r => equipment.includes(r)))) return false
    if (filters.collection === 'favorites' && !prefs.exerciseRules[item.id]?.favorite) return false
    if (filters.collection === 'excluded' && !prefs.exerciseRules[item.id]?.excluded) return false
    return has(requirements(item), filters.equipment) && has(muscles(item), filters.muscle) &&
      (!filters.category || item.category?.toLowerCase() === filters.category) &&
      (!filters.difficulty || item.difficulty === filters.difficulty) &&
      (!filters.pattern || item.movementPattern?.toLowerCase() === filters.pattern) && has(item.goals, filters.goal) &&
      (!query || normalize([item.name, ...item.aliases, ...muscles(item), ...requirements(item), local?.focus].join(' ')).includes(query))
  })
  const pages = Math.ceil(results.length / pageSize)
  const current = Math.max(0, Math.min(page, pages - 1))
  function change(field: keyof typeof empty, value: string) {
    setFilters({ ...filters, [field]: value })
    setPage(0)
  }
  function select(field: keyof typeof options, label: string) {
    return <label>{label}<select value={filters[field]} onChange={e => change(field, e.target.value)}>
      <option value="">All</option>{options[field].map(value => <option key={value} value={value}>{value.replace(/-/g,' ')}</option>)}
    </select></label>
  }
  const go = (n: number) => {
    setPage(n)
    document.getElementById('library-results')?.focus()
  }
  return <section className="catalog">
    <div className="welcome-row"><div><div className="eyebrow">MOVEMENT GUIDES</div><h1>Exercise Library<span>.</span></h1></div></div>
    <div className="catalog-tabs" role="tablist" aria-label="Exercise view">
      {[false,true].map(value => <button key={String(value)} role="tab" id={value?'tab-3d':'tab-all'} aria-selected={three === value}
        tabIndex={three === value ? 0 : -1} aria-controls="catalog-results"
        onKeyDown={event=>{
          if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return
          event.preventDefault()
          const next = event.key === 'End' || (event.key !== 'Home' && !value)
          setThree(next)
          setPage(0)
          document.getElementById(next?'tab-3d':'tab-all')?.focus()
        }}
        onClick={() => { setThree(value); setPage(0) }}>{value ? <Box size={17}/> : <Activity size={17}/>}
        {value ? '3D Exercises' : 'All Exercises'}</button>)}
    </div>
    <section className="catalog-tools">
      <label className="catalog-search"><Search size={18}/><input type="search" aria-label="Search exercises" placeholder="Name, alias or muscle" value={filters.query} onChange={e => change('query',e.target.value)}/></label>
      <div className="catalog-filters">{select('equipment','Equipment')}{select('muscle','Muscle group')}{select('category','Category')}{select('difficulty','Difficulty')}</div>
      <details><summary>Workout filters</summary><div className="catalog-filters">
        {select('pattern','Movement pattern')}{select('goal','Training goal')}
        <label>Collection<select value={filters.collection} onChange={e=>change('collection',e.target.value)}>
          <option value="">All</option><option value="workouts">Workout pool</option><option value="available">My equipment · workout pool</option>
          <option value="favorites">Favorites</option><option value="excluded">Excluded</option>
        </select></label>
      </div></details>
    </section>
    <div className="catalog-count" id="library-results" tabIndex={-1}>
      <span role="status">{results.length} exercises{pages > 1 && ' · Page ' + (current+1) + ' of ' + pages}</span>
      <button className="subtle-link" onClick={()=>{setFilters(empty);setPage(0)}}>Clear filters</button>
    </div>
    <div className="catalog-grid" role="tabpanel" id="catalog-results" aria-labelledby={three?'tab-3d':'tab-all'}>{results.slice(current*pageSize,(current+1)*pageSize).map(item => {
      const src = exerciseFrames(item.id).pop()
      return <article key={item.id}>
        <button className="catalog-open" aria-label={'Open guide for ' + item.name} onClick={()=>onOpen(item)}>
          <span className={'catalog-photo' + (src ? '' : ' catalog-fallback')}>
            {src ? <img src={src} loading="lazy" decoding="async" alt=""/> : <Dumbbell size={34}/>}
            {item.demonstration && <span className="catalog-badge"><Box size={14}/>3D</span>}
          </span>
          <span className="catalog-copy">
            <small>{item.equipment.join(' · ')}</small>
            <strong>{item.name}</strong>
            <span>{item.primary.join(', ')}{item.difficulty && ' · ' + item.difficulty}</span>
          </span>
        </button>
        {item.local && item.eligible && <ExerciseActions exercise={item.local} prefs={prefs} logs={logs} onSave={onSave}/>}
      </article>
    })}</div>
    {!results.length && <p>No matching movements. Clear a filter or search another name.</p>}
    {pages>1 && <nav aria-label="Exercise pages" className="catalog-pages">
      <button className="secondary-button" disabled={!current} onClick={()=>go(current-1)}>Previous</button>
      {current+1} / {pages}
      <button className="secondary-button" disabled={current+1>=pages} onClick={()=>go(current+1)}>Next</button>
    </nav>}
    <SuggestionsPanel cloud={cloud}/>
  </section>
}
