import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { parseArgs } from 'node:util'
import { log } from 'node:console'

const { values } = parseArgs({ options: { source: { type: 'string' }, apply: { type: 'boolean' } } })
if (!values.source) throw Error('Pass --source <extracted Open Exercise Illustrations root>')
const read = async path => JSON.parse(await readFile(path, 'utf8'))
const { revision, hashes } = await read('scripts/illustrations-lock.json')
const source = async path => {
  const data = await readFile(join(values.source, path))
  const sha = createHash('sha1').update('blob '+data.length+'\0').update(data).digest('hex')
  if (sha !== hashes[path]) throw Error('Unexpected source file ' + path)
  return data
}
async function save(path, data) {
  const old = await readFile(path).catch(error => { if (error.code !== 'ENOENT') throw error })
  if (old && (typeof data === 'string' ? old.toString() === data : old.equals(data))) return
  await mkdir(dirname(path), { recursive:true })
  await writeFile(path,data)
}
const { exercises, license } = JSON.parse(await source('exercises.json'))
if (license !== 'CC0-1.0') throw Error('Unexpected license')
const rules = await read('scripts/catalog-rules.json')
const seeds = await read('scripts/curation.json')
const clips = await read('scripts/clip-index.json')
const inventory = await read('docs/home-inventory.json')
const allowed = (await read('scripts/home-equipment.json')).allowed
const selected = exercises.filter(e=>e.equipment.every(key=>Object.hasOwn(rules.equipment,key)))
const illustrations = new Map(selected.map(e=>[e.id,e]))
const animations = new Map(clips.map(a=>[a.clip.id,a]))
const seedIds = new Set(seeds.map(e=>e.id))
for (const id of [...Object.keys(rules.local),...Object.keys(rules.localClips),...Object.keys(rules.localEquipment)])
  if (!seedIds.has(id)) throw Error('Stale workout mapping ' + id)
for (const id of Object.keys(rules.steps)) if (!animations.has(id)) throw Error('Stale guidance ' + id)
for (const id of Object.keys(rules.setup)) if (!illustrations.has(id)) throw Error('Stale equipment mapping ' + id)
const unique = items => [...new Set(items)]
const normalize = name => name.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
const catalog = []
const usedImages = new Set(), usedClips = new Set()
const files = new Map()
for (const e of selected) {
  if (!e.muscles.primary.length || !['hold','start,end','start,mid,end'].includes(e.frames.join())) throw Error('Invalid metadata '+e.id)
  for (const frame of e.frames) {
    const path = e.images[frame]
    if (path !== 'images/'+e.id+'/'+frame+'.webp') throw Error('Invalid frame '+path)
    files.set(path,await source(path))
  }
}
for (const [id,clip] of Object.entries(rules.pairs)) {
  if (!illustrations.has(id) || !animations.has(clip)) throw Error('Unknown crosswalk '+id+' '+clip)
}
const labels = { band:'Resistance bands',anchor:'Band anchor',bench:'Bench',step:'Platform',dumbbells:'Dumbbells',kettlebell:'Kettlebells' }
function add(id, local, artId, demo) {
  const art = illustrations.get(artId)
  const asset = animations.get(demo)
  if (artId && (!art || usedImages.has(artId))) throw Error('Invalid illustration '+artId)
  if (demo && (!asset || usedClips.has(demo) || asset.models.length!==2 || !asset.equipment.every(e=>allowed.includes(e)))) throw Error('Invalid animation '+demo)
  if (art && asset) {
    for (const [source, label] of [['dumbbell','Dumbbells'],['kettlebell','Kettlebells'],['band','Bands']]) {
      const expected = art.equipment.includes(source) || (source==='band' && art.equipment.includes('mini-band'))
      if (expected !== asset.equipment.includes(label)) throw Error('Check load for ' + id)
    }
  }
  if (art) usedImages.add(art.id)
  if (asset) usedClips.add(demo)
  const name = rules.names[id] ?? local?.name ?? art?.name ?? asset.clip.name
  const aliases = unique([art?.name, ...art?.aliases ?? [], asset?.clip.name].filter(a=>a && normalize(a)!==normalize(name)))
  const equipment = unique([
    ...local?.requires.map(k=>labels[k]) ?? [], ...rules.localEquipment[id] ?? [],
    ...art?.equipment.map(k=>rules.equipment[k]) ?? [], ...rules.setup[artId] ?? [],
    ...asset?.equipment.map(k=>k==='Bands'?'Resistance bands':k) ?? [],
  ])
  if (!equipment.length || (equipment.length===1 && equipment[0]==='Mat')) equipment.unshift('Bodyweight')
  if (equipment.some(e=>!e)) throw Error('Unknown equipment '+id)
  if (rules.equipmentOverrides[artId]) equipment.splice(0,equipment.length,...rules.equipmentOverrides[artId])
  const muscles = asset?.clip.muscles ?? []
  const max = Math.max(...muscles.map(m=>m.share))
  const primary = art?.muscles.primary ?? muscles.filter(m=>m.share===max).map(m=>m.name)
  const secondary = art?.muscles.secondary ?? muscles.filter(m=>m.share!==max).map(m=>m.name)
  const eligible = Boolean(local?.eligible && local.trackingUnit && (art?.level || local.difficulty) && (art?.movementPattern || local.pattern))
  const sources = [
    ...(art ? [{ provider:'open-exercise-illustrations', id:art.id, role:'illustration', revision, license:'CC0-1.0', licenseFile:'public/exercises/movement-sequences/LICENSE' }] : []),
    ...(asset ? [{ provider:'talktofit-3d-exercises', id:demo, role:'animation', revision:inventory.revision, license:'MIT', licenseFile:'src/third-party/talktofit/LICENSE' }] : []),
  ]
  const guidanceSource = local || rules.steps[demo] ? { provider:'fitogether', id:local?.id ?? demo } : null
  if (guidanceSource) sources.push({ provider:'fitogether', id:guidanceSource.id, role:'guidance', revision:null, license:null, licenseFile:null })
  catalog.push({
    id, name, normalizedName:normalize(name), aliases, equipment, primary, secondary,
    category:art?.category ?? asset?.category ?? local.kind, region:null,
    movementPattern:art?.movementPattern ?? local?.pattern ?? null, difficulty:art?.level ?? null,
    impact:art?.impact ?? null, unilateral:art?.unilateral ?? null,
    trackingType:local?.trackingUnit ?? null, sources, guidanceSource,
    art:art ? { id:art.id, frames:art.frames } : null, demo:demo ?? null,
    local, steps:rules.steps[demo] ?? null, eligible,
    review:eligible?'curated':local?'needs-review':'imported',
  })
}
for (const seed of seeds) {
  const art = Object.hasOwn(rules.local,seed.id) ? rules.local[seed.id] : illustrations.has(seed.id) ? seed.id : null
  add(seed.id,seed,art,rules.pairs[art] ?? rules.localClips[seed.id])
}
for (const e of selected) if (!usedImages.has(e.id)) add('oei-'+e.id,null,e.id,rules.pairs[e.id])
for (const {clip} of clips) if (!usedClips.has(clip.id)) add('ttf-'+clip.id,null,null,clip.id)
const duplicates = Object.values(Object.groupBy(catalog,e=>e.normalizedName)).filter(g=>g.length>1).map(g=>g.map(e=>e.id))
if (duplicates.length) throw Error('Distinguish variations '+JSON.stringify(duplicates))
if (usedImages.size!==selected.length || usedClips.size!==clips.length || unique(catalog.map(e=>e.id)).length!==catalog.length) throw Error('Coverage mismatch')
const summary = {
  revision, demoRevision:inventory.revision, sourceRows:exercises.length, illustrations:selected.length, animations:clips.length,
  overlaps:catalog.filter(e=>e.art && e.demo).length, canonical:catalog.length, eligible:catalog.filter(e=>e.eligible).length,
  frames:files.size, illustrationBytes:[...files.values()].reduce((n,b)=>n+b.length,0), demoBytes:inventory.bytes,
  sourceRecords:{ illustrations:catalog.filter(e=>e.sources.some(s=>s.provider==='open-exercise-illustrations')).length,
    animations:catalog.filter(e=>e.sources.some(s=>s.provider==='talktofit-3d-exercises')).length,
    fitogetherGuidance:catalog.filter(e=>e.guidanceSource).length },
  missingMetadata:Object.fromEntries(['movementPattern','difficulty','impact','trackingType'].map(field=>[field,catalog.filter(e=>e[field]==null).length])),
  reviewStatus:{ curated:catalog.filter(e=>e.review==='curated').length,
    needsReview:catalog.filter(e=>e.review==='needs-review').length, imported:catalog.filter(e=>e.review==='imported').length },
  workoutReadiness:{ eligible:catalog.filter(e=>e.eligible).length,
    missingMovementPattern:catalog.filter(e=>e.eligible&&!e.movementPattern).length,
    missingDifficulty:catalog.filter(e=>e.eligible&&!e.difficulty).length,
    missingTrackingType:catalog.filter(e=>e.eligible&&!e.trackingType).length,
    missingSource:catalog.filter(e=>e.eligible&&!e.sources.length).length },
}
log(summary)
const excluded = exercises.filter(e=>!usedImages.has(e.id)).map(({id,equipment})=>({id,equipment}))
const records = catalog.map(({id,art,demo,eligible})=>({id,illustration:art?.id ?? null,demo,eligible}))
await save('docs/catalog-migration.json',JSON.stringify({summary,records,excluded},null,2)+'\n')
if (values.apply) {
  const dir='public/exercises/movement-sequences/'
  await save(dir+'LICENSE',await source('LICENSE'))
  for(const [path,bytes] of files) await save(dir+path.slice('images/'.length),bytes)
  const demos={revision:inventory.revision,clips:Object.fromEntries(clips.map(({clip})=>[clip.id,clip]))}
  await save('src/demoCatalog.json',JSON.stringify(demos)+'\n')
  await save('src/catalog.json',JSON.stringify(catalog)+'\n')
}
