import { it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { Asset, readClip, type RigHeader } from './third-party/talktofit/player/asset'
import { Skin } from './third-party/talktofit/player/skin'

import home from '../scripts/clip-index.json'
import pilot from './demoCatalog.json'
import policy from '../scripts/home-equipment.json'
import report from '../docs/home-inventory.json'

it('keeps one inventory row per ID and restricts discovery to supported equipment', () => {
  const ids = report.inventory.map(e => e.id)
  expect(new Set(ids).size).toBe(ids.length)
  expect(home.map(e => e.clip.id)).toEqual(report.inventory.filter(e => e.status === 'included').map(e => e.id))
  for (const { equipment, clip } of home) {
    expect(equipment.length).toBeGreaterThan(0)
    expect(equipment.every(e => policy.allowed.includes(e))).toBe(true)
    const group = equipment.join('+') as keyof typeof policy.groups
    expect(policy.groups[group]).toContain(clip.id)
  }
})

it('resolves every clip, rig, texture and equipment pair and samples poses', () => {
  const root = 'public/demos/' + pilot.revision + '/'
  const bytes = (p: string) => Uint8Array.from(readFileSync(root + p)).buffer
  const rigs = new Map<string, Asset<RigHeader>>()
  const checked = new Set<string>()
  for (const { clip, models } of home) for (const sex of models) {
    const file = readClip(bytes('clips/' + clip.id + '-' + sex + '.bin'))
    const h = file.header
    const rig = 'rigs/' + h.rig
    if (!rigs.has(rig)) rigs.set(rig, new Asset<RigHeader>(JSON.parse(readFileSync(root + rig + '.json','utf8')), bytes(rig + '.bin')))
    const skin = new Skin(file, rigs.get(rig)!)
    expect(skin.frames, clip.id).toBe(clip.frames)
    for (const frame of [0, Math.floor(skin.frames / 2), skin.frames - 1]) {
      skin.pose(frame)
      if (!skin.points.every(Number.isFinite)) throw Error(clip.id + ' invalid pose')
    }
    for (const mistake of clip.mistakes) expect(h.paths[mistake.id]).toBeTruthy()
    for (const name of [h.prop, h.stationary, ...(h.pieces ?? []).map(p => p[0]), ...(h.rigid ?? [])]) {
      if (!name || checked.has(name)) continue
      checked.add(name)
      const base = 'equipment/' + name
      const mesh = new Asset(JSON.parse(readFileSync(root + base + '.json','utf8')), bytes(base + '.bin'))
      expect(mesh.floats('positions').length).toBeGreaterThan(0)
      expect(mesh.floats('normals').length).toBe(mesh.floats('positions').length)
      expect(mesh.array('indices', Uint16Array).length).toBeGreaterThan(0)
      if (name.startsWith('gym-')) expect(readFileSync(root + 'equipment/gym3d-LICENSE.txt','utf8')).toContain('devteamdrew')
    }
  }
  for (const sex of new Set(home.flatMap(e => e.models))) expect(bytes('skins/' + sex + '.jpg').byteLength).toBeGreaterThan(0)
}, 60000)

