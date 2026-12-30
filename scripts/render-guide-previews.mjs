import { chromium } from 'playwright'
import { createServer } from 'vite'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { Buffer } from 'node:buffer'
import { log } from 'node:console'

import process from 'node:process'
import { existsSync } from 'node:fs'
const { revision } = JSON.parse(await readFile('docs/home-inventory.json'))
const catalog = JSON.parse(await readFile('src/catalog.json'))
const directory = 'public/demos/' + revision + '/thumbs-v1'
await mkdir(directory, {recursive:true})
const server = await createServer({server:{host:'127.0.0.1'}})
await server.listen()
try {
  const browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'msedge',args:['--enable-unsafe-swiftshader']})
  try {
    const page = await browser.newPage()
    await page.route('https://**', r => r.abort())
    await page.goto(server.resolvedUrls.local[0])
    await page.evaluate(async revision => {
      const { ExercisePlayer } = await import('/src/third-party/talktofit/player/index.ts')
      const canvas = globalThis.document.createElement('canvas')
      canvas.style.cssText = 'width:560px;height:440px'
      globalThis.document.body.replaceChildren(canvas)
      const player = new ExercisePlayer(canvas, { data:'/demos/' + revision, background:0x0b0d10 })
      globalThis.capture = async id => {
        await player.load(id, 'male')
        const frames = []
        const alternate = ['walking-lunge','forward-lunge','walking-knee-hugs','standing-alternating-dumbbell-overhead-press','high-knees-running','skater-bound','dead-bug','bird-dog','dumbbell-reverse-lunge','mountain-climber'].includes(id)
        for (const position of [0, alternate ? 0.25 : 0.45]) {
          player.seek(position * player.frames)
          await new Promise(resolve => globalThis.requestAnimationFrame(() => {
            frames.push(canvas.toDataURL('image/webp',0.9).split(',')[1])
            resolve()
          }))
        }
        return frames
      }
    }, revision)
    for (const {demo:id, art} of catalog) {
      if (!id || art) continue
      if (!process.argv.includes('--force') && [0,1].every(i=>existsSync(directory+'/'+id+'-'+i+'.webp'))) continue
      const frames = await page.evaluate(id => globalThis.capture(id), id)
      for (const [i, frame] of frames.entries()) {
        const bytes = Buffer.from(frame,'base64')
        if (bytes.length < 900) throw Error('Empty preview ' + id)
        await writeFile(directory + '/' + id + '-' + i + '.webp', bytes)
      }
      log(id)
    }
  } finally { await browser.close() }
} finally { await server.close() }
