import { catalogById } from './catalog'
import demos from './demoCatalog.json'
import { publicAsset } from './publicAsset'

export function guidePreview(id: keyof typeof demos.clips, frame = 1) {
  return publicAsset('/demos/' + demos.revision + '/thumbs-v1/' + id + '-' + frame + '.webp')
}

export function exerciseFrames(id: string) {
  const item = catalogById.get(id)
  if (!item) return []
  const { art, demonstration } = item
  if (art) return art.frames.map(frame =>
    publicAsset('/exercises/movement-sequences/' + art.id + '/' + frame + '.webp'))
  if (demonstration) return [0, 1].map(i => guidePreview(demonstration.id, i))
  return [0, 1].map(i => publicAsset('/exercises/guide-stills/' + id + '-' + i + '.webp'))
}
