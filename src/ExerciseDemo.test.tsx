import { afterEach, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { exerciseLibrary, guideLibrary } from './training'
import { exerciseFrames } from './exerciseMedia'
import { ExerciseDemo } from './ExerciseDemo'
import { readClip } from './third-party/talktofit/player/asset'
import catalog from './demoCatalog.json'

afterEach(cleanup)

it('only offers reviewed variants with both local clips and matching muscle groups', () => {
  const mapped = guideLibrary.filter(e => e.demonstration)
  expect(mapped.length).toBeGreaterThanOrEqual(28)
  for (const exercise of mapped) {
    const id = exercise.demonstration!.id
    for (const sex of ['female','male']) {
      const bytes = readFileSync('public/demos/' + catalog.revision + '/clips/' + id + '-' + sex + '.bin')
      const { header } = readClip(Uint8Array.from(bytes).buffer)
      const clip = catalog.clips[exercise.demonstration!.id]
      expect(header.counts.length).toBe(clip.muscles.length + 1)
      expect(header.fps).toBe(clip.fps)
    }
  }
})

it('does not allocate a canvas before opt-in or after closing during load', () => {
  const exercise = exerciseLibrary.find(e => e.id === 'bird-dog')!
  const view = render(<ExerciseDemo exercise={exercise}/>)
  expect(view.container.querySelector('canvas')).toBeNull()
  fireEvent.click(screen.getByText('View 3D demo'))
  expect(view.container.querySelector('canvas')).toBeTruthy()
  fireEvent.click(screen.getByText('Close 3D demo'))
  expect(view.container.querySelector('canvas')).toBeNull()
  view.rerender(<ExerciseDemo exercise={exerciseLibrary.find(e => e.id === 'wall-push-up')!}/>)
  expect(view.container).toBeEmptyDOMElement()
})

it('gives each guide a visual and keeps new guides outside workout selection', () => {
  const ids = new Set(exerciseLibrary.map(e => e.id))
  expect(new Set(guideLibrary.map(e => e.id)).size).toBe(guideLibrary.length)
  for (const e of guideLibrary) {
    expect(exerciseFrames(e.id).length).toBeGreaterThan(0)
    if (!ids.has(e.id)) expect(e.demonstration?.id).toBe(e.id)
  }
  expect(guideLibrary.find(e => e.id === 'single-leg-balance')?.demonstration).toBeUndefined()
  expect(ids.has('band-curl')).toBe(false)
})
