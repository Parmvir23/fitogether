import { Buffer } from 'node:buffer'
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import process from 'node:process'
import { parseArgs } from 'node:util'
import { log } from 'node:console'

const revision = '61230a8e997d0199d31db7978fc77ba22f13c1dd'
const root = 'public/demos/' + revision
const repo = 'cihataykas/talktofit-3d-exercises'
const { values } = parseArgs({ options: {
  'dry-run': { type: 'boolean' }, report: { type: 'boolean' },
  source: { type: 'string', default: process.env.TTF },
  tree: { type: 'string', default: process.env.TTF_TREE },
}})
async function download(url) {
  const response = await globalThis.fetch(url, { signal: globalThis.AbortSignal.timeout(60000) })
  if (!response.ok) throw Error(url + ' ' + response.status)
  return Buffer.from(await response.arrayBuffer())
}
let changed = 0
async function save(path, data) {
  const old = await readFile(path).catch(e => { if (e.code !== 'ENOENT') throw e })
  if (old?.equals(data)) return
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, data)
  changed++
}
const tree = JSON.parse(await (values.tree ? readFile(values.tree) :
  download('https://api.github.com/repos/' + repo + '/git/trees/' + revision + '?recursive=1')))
if (tree.sha !== revision || tree.truncated) throw Error('Wrong or incomplete revision')
const files = new Map(tree.tree.filter(f => f.type === 'blob').map(f => [f.path, f]))
const cache = new Map()
async function source(path) {
  if (!files.has(path)) throw Error('Missing dependency ' + path)
  if (!cache.has(path)) {
    const b = values.source ? await readFile(values.source + '/' + path) :
      await download('https://raw.githubusercontent.com/' + repo + '/' + revision + '/' + path)
    const hash = createHash('sha1').update('blob ' + b.length + '\0').update(b).digest('hex')
    if (files.get(path).sha !== hash) throw Error('Source mismatch ' + path)
    cache.set(path, b)
  }
  return cache.get(path)
}
const { groups, allowed, assets: assetRules } = JSON.parse(await readFile('scripts/home-equipment.json'))
const rules = new Map()
for (const [group, ids] of Object.entries(groups)) {
  for (const id of ids) {
    if (rules.has(id)) throw Error('Duplicate rule ' + id)
    rules.set(id, group)
  }
}
const catalog = JSON.parse(await source('data/catalog.json'))
const inventory = [], selected = new Set(), home = [], seen = new Set()
const totals = { included: 0, excluded: 0, unclassified: 0 }
const counts = {}
const categories = {
  a_squat:'Squats', b_lunge:'Lunges and steps', c_legs:'Legs', c_pull:'Arms',
  d_hinge:'Hinges and carries', e_glutes:'Hips and lower legs', f_bench:'Chest and arms',
  g_push:'Push exercises', h_press:'Presses', i_raise:'Shoulders', j_arms:'Arms',
  k_rows:'Rows', l_pulls:'Pulls', m_core:'Core', n_power:'Power and conditioning',
  q_mobility:'Mobility', r_cardio:'Cardio',
}
function checkLayout(header, size, path) {
  for (const [start, length] of Object.values(header.layout)) {
    if (start < 0 || length < 0 || start + length > size) throw Error('Invalid section ' + path)
  }
}
for (const row of catalog) {
  const { id, set } = row
  if (!row.muscles.length || row.muscles.some(m => !Number.isFinite(m.share))) throw Error('Invalid muscle shares ' + id)
  if (seen.has(id) || !/^[a-z0-9-]+$/.test(id)) throw Error('Invalid or duplicate ID ' + id)
  seen.add(id)
  const motion = 'motions/sets/' + set + '.py'
  await source(motion)
  const group = rules.get(id) ?? '?No equipment review'
  const flagged = /^[!?]/.test(group)
  const equipment = flagged ? [] : group.split('+')
  const status = group.startsWith('!') || equipment.some(e => !allowed.includes(e))
    ? 'excluded' : flagged ? 'unclassified' : 'included'
  const assets = new Set(), models = [], props = new Set()
  for (const sex of ['female','male']) {
    const path = 'clips/' + id + '-' + sex + '.bin'
    if (!files.has('data/' + path)) continue
    models.push(sex)
    const b = await source('data/' + path)
    const offset = b.readUInt32LE(4)
    if (b.toString('ascii',0,4) !== 'TTF1' || offset % 16 || offset >= b.length) throw Error(path)
    const h = JSON.parse(b.toString('utf8',8,offset))
    checkLayout(h, b.length - offset, path)
    if (h.fps !== row.fps || h.counts.length !== row.muscles.length + 1 ||
        !h.paths.good || row.mistakes.some(m => !h.paths[m.id])) throw Error('Catalog mismatch ' + path)
    assets.add(path)
    assets.add('skins/' + sex + '.jpg')
    for (const name of [h.prop,h.stationary,...(h.rigid ?? []),...(h.pieces ?? []).map(p => p[0])].filter(Boolean)) {
      if (!/^[a-zA-Z0-9_-]+$/.test(name)) throw Error(path)
      props.add(name)
    }
    if (!/^[a-zA-Z0-9_-]+$/.test(h.rig)) throw Error(path)
    const rig = 'rigs/' + h.rig
    assets.add(rig + '.bin')
    assets.add(rig + '.json')
    if (createHash('sha256').update(await source('data/' + rig + '.bin')).digest('hex') !== h.rigHash) throw Error('Rig mismatch ' + path)
    if (status !== 'included') cache.delete('data/' + path)
  }
  if (!models.length) throw Error('Missing clips ' + id)
  for (const name of props) {
    for (const ext of ['json','bin']) assets.add('equipment/' + name + '.' + ext)
    if (name.startsWith('gym-')) assets.add('equipment/gym3d-LICENSE.txt')
    if (status !== 'included' || /^set-[a-f0-9]{12}$/.test(name)) continue
    const required = groupsByAsset(name)
    if (!required || !equipment.includes(required)) throw Error('Review dependency ' + id + ' ' + name)
  }
  for (const path of assets) if (!files.has('data/' + path)) throw Error('Missing ' + path)
  totals[status]++
  inventory.push({ id, status, equipment, reason: flagged ? group.slice(1) : group, motion, models, props: [...props], assets: [...assets] })
  if (status !== 'included') continue
  if (!categories[set]) throw Error('Missing category ' + set)
  for (const e of equipment) counts[e] = (counts[e] ?? 0) + 1
  for (const path of assets) selected.add(path)
  home.push({ clip: row, equipment, models, category: categories[set] })
}
function groupsByAsset(name) {
  return Object.entries(assetRules).find(([, names]) => names.includes(name))?.[0]
}
for (const id of rules.keys()) if (!seen.has(id)) throw Error('Unknown rule ' + id)
let bytes = 0
for (const path of selected) {
  const data = await source('data/' + path)
  bytes += data.length
  if (path.endsWith('.json')) checkLayout(JSON.parse(data), files.get('data/' + path.replace(/json$/, 'bin')).size, path)
}
const summary = { revision, totals, counts, files: selected.size, bytes }
log(summary)
if (values.report || !values['dry-run']) {
  await save('docs/home-inventory.json', Buffer.from(JSON.stringify({ ...summary, inventory }, null, 2) + '\n'))
}
if (!values['dry-run']) {
  for (const path of selected) await save(root + '/' + path, await source('data/' + path))
  for (const file of ['LICENSE','PROVENANCE.md']) await save(root + '/' + file, await readFile('src/third-party/talktofit/' + file))
  await save(root + '/three-LICENSE.txt', await readFile('node_modules/three/LICENSE'))
  await save('scripts/clip-index.json', Buffer.from(JSON.stringify(home) + '\n'))
}
log(changed, 'files changed')
