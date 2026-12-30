import { generateTrainingProgram } from './trainingProgram'
import { readFileSync } from 'node:fs'
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen, fireEvent, within } from '@testing-library/react'
import { catalog, catalogById, workoutMovements } from './catalog'
import { equipmentOptions, readPreferences, defaultPreferences, alternativesFor } from './training'
import { members } from './domain'
import { guidePreview } from './exerciseMedia'
import { ExerciseLibraryPage } from './ExerciseLibraryPage'
import { MovementGuide } from './MovementGuide'
import demos from './demoCatalog.json'
import inventory from '../docs/catalog-migration.json'
import rules from '../scripts/catalog-rules.json'

afterEach(cleanup)
it('accounts for each source record and keeps variations separate',()=>{
  const { summary, records } = inventory
  const art = catalog.flatMap(e=>e.art ? [e.art.id] : [])
  expect(catalogById.size).toBe(catalog.length)
  expect(new Set(catalog.map(e=>e.normalizedName)).size).toBe(catalog.length)
  expect(new Set(art).size).toBe(summary.illustrations)
  expect(art).toHaveLength(summary.illustrations)
  expect(art.length + inventory.excluded.length).toBe(summary.sourceRows)
  expect(catalog.filter(e=>e.art && e.demonstration)).toHaveLength(summary.overlaps)
  expect(summary.reviewStatus).toEqual({ curated:60, needsReview:24, imported:319 })
  expect(catalog.map(e=>({id:e.id,illustration:e.art?.id ?? null,demo:e.demonstration?.id ?? null,eligible:e.eligible}))).toEqual(records)
  expect(catalogById.get('band-squat')?.art).toBeNull()
  expect(catalogById.get('oei-band-squat')?.demonstration).toBeUndefined()
  expect(catalogById.get('bulgarian-split-squat')?.demonstration?.id).toBe('dumbbell-bulgarian-split-squat')
  expect(catalogById.get('single-leg-balance')?.demonstration).toBeUndefined()
  for (const item of catalog) {
    expect(item.sources.length, item.id).toBeGreaterThan(0)
    expect(item.review,item.id).toBe(item.eligible ? 'curated' : item.local ? 'needs-review' : 'imported')
    expect(item.trackingType, item.id).toBe(item.local?.trackingUnit ?? null)
    expect(item.sources.filter(source => source.provider === 'open-exercise-illustrations').map(source => source.id))
      .toEqual(item.art ? [item.art.id] : [])
    expect(item.sources.filter(source => source.provider === 'talktofit-3d-exercises').map(source => source.id))
      .toEqual(item.demonstration ? [item.demonstration.id] : [])
    expect(item.sources.every(source => source.provider === 'fitogether' || (source.revision && source.license && source.licenseFile)), item.id).toBe(true)
    expect(item.sources.filter(source => source.role === 'guidance').map(source => source.provider))
      .toEqual(item.guidanceSource ? ['fitogether'] : [])
    expect(item.guidanceSource, item.id).toEqual(item.local || item.steps ? { provider:'fitogether', id:item.local?.id ?? item.demonstration?.id } : null)
  }
})

it('resolves equipment, coaching, progression and WebP references', () => {
  const clips = []
  const allowed = new Set([...Object.values(rules.equipment), 'Stable support','Bodyweight','Chair','Mat','Band anchor'])
  for(const item of catalog) {
    expect(item.name.trim()).toBeTruthy()
    expect(item.equipment.length).toBeGreaterThan(0)
    expect(item.equipment.every(e=>allowed.has(e)),item.id).toBe(true)
    expect(item.primary.length,item.id).toBeGreaterThan(0)
    for(const id of [...item.progressions,...item.regressions,...item.local?.details?.prerequisites ?? []])
      expect(catalogById.has(id), item.id+' refers to '+id).toBe(true)
    if(!item.local) expect(item.eligible).toBe(false)
    if(item.eligible) expect(item.trackingType,item.id).toBeTruthy()
    if(item.art) {
      expect(item.difficulty).toBeTruthy()
      expect(item.movementPattern).toBeTruthy()
      expect(typeof item.unilateral).toBe('boolean')
    }
    if(!item.demonstration) continue
    clips.push(item.demonstration.id)
    if (!item.art) for(const i of [0,1]){
      const file=readFileSync('public'+guidePreview(item.demonstration.id,i))
      expect(file.toString('ascii',8,12)).toBe('WEBP')
    }
  }
  expect(clips.sort()).toEqual(Object.keys(demos.clips).sort())
})

it('keeps browse-only items out of plans and substitutions for every family profile',()=>{
  expect(workoutMovements).toHaveLength(60)
  for (const item of catalog) {
    if (!item.eligible) continue
    expect(item.local,item.id).toBeTruthy()
    expect(item.difficulty,item.id).toBeTruthy()
    expect(item.movementPattern,item.id).toBeTruthy()
    expect(item.trackingType,item.id).toBeTruthy()
    expect(item.sources.length,item.id).toBeGreaterThan(0)
  }
  for (const member of members) {
    const prefs={...defaultPreferences,level:member.id.startsWith('parent')?'starting' as const:defaultPreferences.level}
    for (const plan of generateTrainingProgram(prefs,[],member.id,'test').program!.weeks[0]!.sessions) for (const movement of plan.exercises) {
      for(const candidate of [movement,...alternativesFor(movement,prefs,[])])
        expect(catalogById.get(candidate.id)?.eligible).toBe(true)
    }
  }
})

it('paginates one catalog and switches tabs with no WebGL on cards',()=>{
  const onOpen=vi.fn()
  const {container}=render(<ExerciseLibraryPage prefs={defaultPreferences} logs={[]} cloud={false} onSave={async()=>{}} onOpen={onOpen}/>)
  expect(screen.getAllByRole('article')).toHaveLength(24)
  fireEvent.click(screen.getByText('Next'))
  fireEvent.click(screen.getByRole('tab',{name:'3D Exercises'}))
  expect(screen.getByRole('tabpanel').querySelectorAll('.catalog-badge')).toHaveLength(24)
  fireEvent.change(screen.getByPlaceholderText('Name, alias or muscle'),{target:{value:'ankle rocks'}})
  expect(screen.queryByRole('article')).toBeNull()
  fireEvent.click(screen.getByRole('tab',{name:'All Exercises'}))
  fireEvent.click(within(screen.getByRole('article')).getByRole('button',{name:/Open guide/}))
  expect(onOpen).toHaveBeenCalledWith(catalogById.get('ankle-rocks'))
  expect(container.querySelector('canvas')).toBeNull()
})

it('prefers CC0 positions and keeps cues visible without a renderer',()=>{
  render(<MovementGuide exercise={catalogById.get('bird-dog')!} onClose={()=>{}}/>)
  expect(screen.getByText(catalogById.get('bird-dog')!.local!.details!.steps[0])).toBeTruthy()
  expect(screen.getByText('View 3D demo')).toBeTruthy()
  expect(document.querySelector('img')?.src).toContain('movement-sequences/bird-dog/start.webp')
  expect(document.querySelector('canvas')).toBeNull()
})

it('does not fabricate instructions for imported exercises',()=>{
  render(<MovementGuide exercise={catalogById.get('oei-archer-push-up')!} onClose={()=>{}}/>)
  expect(screen.getByText(/No reviewed written instructions/)).toBeTruthy()
})

it('keeps all home equipment and starting-level selections in the reviewed pool',()=>{
  const prefs = readPreferences({equipment:equipmentOptions.map(e=>e.id),level:'starting',impact:true,hiit:true,power:true})
  for (const member of members) for (const plan of generateTrainingProgram(prefs,[],member.id,'test').program!.weeks[0]!.sessions) {
    for (const exercise of plan.exercises) {
      expect(catalogById.get(exercise.id)?.eligible).toBe(true)
      expect(exercise.details?.difficulty).toBe('beginner')
    }
  }
})
