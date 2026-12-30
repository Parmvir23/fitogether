/* global localStorage, document, innerWidth */
import assert from 'node:assert/strict'
import process from 'node:process'
import console from 'node:console'
import { chromium } from 'playwright'

const url = process.argv[2] ?? 'http://127.0.0.1:5189/'
const browser = await chromium.launch({ args:['--enable-unsafe-swiftshader'] })
const day = new Date('2026-12-29T20:00:00Z')

function nav(page, width) {
  return async name => {
    if (width < 600) await page.getByRole('button',{name:'Open menu'}).click()
    await page.getByRole('navigation',{name:'Main navigation'}).getByRole('button',{name,exact:true}).click()
  }
}

async function build(page, options) {
  const { width, level, goal, split, equipment, days } = options
  await nav(page,width)('Settings')
  await page.getByRole('combobox',{name:'Current fitness level'}).selectOption(level)
  await page.getByRole('combobox',{name:'Primary training goal'}).selectOption(goal)
  await page.getByRole('combobox',{name:'Preferred session length'}).selectOption('40')
  for (const name of ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']) {
    const day = page.getByRole('checkbox',{name,exact:true})
    if (await day.isChecked()) await day.uncheck()
  }
  for (const name of days) await page.getByRole('checkbox',{name,exact:true}).check()
  for (const name of equipment) await page.getByRole('checkbox',{name,exact:true}).check()
  await page.getByRole('combobox',{name:'Workout split'}).selectOption(split)
  if (split === 'custom') for (const [name,type] of Object.entries(options.custom)) {
    await page.getByRole('combobox',{name:`${name} session`}).selectOption(type)
  }
  await page.getByRole('button',{name:'Save preferences'}).click()
  await page.getByText('Training profile saved.').waitFor()
  await nav(page,width)('Workouts')
  await page.getByRole('button',{name:'Build program'}).click()
  await page.getByRole('button',{name:'Build draft'}).click()
  await page.getByRole('tab',{name:'Week 4'}).click()
  await page.getByRole('tab',{name:'Week 1'}).click()
  await page.getByRole('button',{name:'Activate program'}).click()
  await page.getByText('Program activated for this profile.').waitFor()
  await page.getByRole('button',{name:'Return to workouts'}).click()
}

async function newProfile(member,width) {
  const page = await browser.newPage({viewport:{width,height:880},timezoneId:'America/Los_Angeles'})
  page.setDefaultTimeout(8000)
  await page.clock.setFixedTime(day)
  await page.addInitScript(id => {
    localStorage.setItem('fitogether-member',id)
    localStorage.setItem('fitogether-private-profiles',JSON.stringify({[id]:{age:null,completed:true}}))
  },member)
  const errors = []
  page.on('pageerror',error => errors.push(error.message))
  await page.goto(url)
  assert.match(await page.title(),/fitogether/i)
  return {page,errors}
}

const results = []
try {
  for (const width of [390,1440]) {
    const member = width === 390 ? 'you' : 'wife'
    const primary = member === 'you'
    const {page,errors} = await newProfile(member,width)
    await build(page,{width,level:primary ? 'regular' : 'starting',goal:primary ? 'strength' : 'general',
      split:primary ? 'custom' : 'full',days:primary ? ['Tuesday','Thursday','Saturday'] : ['Tuesday','Friday'],
      equipment:primary ? ['Dumbbells (including Bowflex)','Resistance band'] : [],
      custom:{Tuesday:'full',Thursday:'mobility',Saturday:'lower'}})
    await page.getByRole('button',{name:'Tuesday, Strength'}).click()
    const card = page.locator('.workout-day-card')
    const title = await card.getByRole('heading').innerText()
    await page.getByRole('button',{name:'Preview',exact:true}).click()
    const preview = await card.locator('.workout-card-preview li').first().innerText()
    await nav(page,width)('Today')
    assert.equal(await page.locator('.quest-hero h2').innerText(),title)
    await nav(page,width)('Calendar')
    assert.equal(await page.locator('.agenda-row').first().locator('strong').innerText(),title)
    const futureDay = page.locator('.month-day').filter({has:page.getByText('29',{exact:true})})
    assert.equal(await futureDay.locator('i').getAttribute('title'),title)
    assert.equal(await page.locator('.month-day').filter({has:page.getByText('22',{exact:true})}).locator('i').count(),0)
    await page.locator('.agenda-row').first().getByRole('button',{name:`Start ${title}`}).click()

    const workout = page.getByRole('dialog',{name:title})
    const firstExercise = await workout.locator('.guided-content h3').innerText()
    assert.ok(preview.includes(firstExercise))
    await workout.getByRole('button',{name:`Open guide for ${firstExercise}`}).click()
    const guide = page.getByRole('dialog',{name:firstExercise})
    await guide.locator('img').first().waitFor()
    if (primary) {
      await guide.getByRole('button',{name:'View 3D demo'}).click()
      await guide.getByRole('slider',{name:'Movement frame'}).waitFor({timeout:20000})
      await guide.getByRole('button',{name:'Play',exact:true}).click()
      await guide.getByRole('button',{name:'Pause',exact:true}).waitFor()
    }
    await guide.getByRole('button',{name:'Close movement guide'}).click()
    await workout.getByRole('spinbutton',{name:'Reps',exact:true}).fill('8')
    if (primary) {
      await workout.getByRole('combobox',{name:'Weight unit'}).selectOption('kg')
      await workout.getByRole('spinbutton',{name:'Weight per implement'}).fill('12.5')
    }
    await workout.getByRole('button',{name:'Complete set'}).click()
    await workout.getByRole('button',{name:'Pause rest'}).click()
    await workout.getByRole('button',{name:'Save progress and exit'}).click()
    await page.reload()
    await nav(page,width)('Workouts')
    await page.getByRole('button',{name:`Resume ${title}`}).click()
    await workout.getByRole('button',{name:'Resume rest'}).waitFor()
    await workout.getByRole('button',{name:'Set 1 · Done'}).click()
    await workout.getByText(primary ? /8 reps · 12.5 kg/ : /8 reps/).waitFor()

    if (primary) {
      await workout.getByText('All movements',{exact:true}).click()
      const plank = workout.getByRole('button',{name:/Forearm plank · Open/})
      if (await plank.count()) {
        await plank.click()
        await workout.getByRole('spinbutton',{name:'Seconds',exact:true}).fill('25')
        await workout.getByRole('button',{name:'Complete set'}).click()
      }
    }

    for (let i=0;i<15;i++) {
      const next = workout.getByRole('button',{name:/^(Skip movement|Next movement|Skip remaining & continue)$/})
      if (!await next.count()) break
      await next.click()
    }
    await workout.getByRole('button',{name:'Finish & save quest'}).evaluate(button => {button.click();button.click()})
    await page.getByText(/Quest complete/).waitFor()
    await nav(page,width)('Mobility')
    await page.getByRole('button',{name:'Wrists and Hands'}).click()
    await page.getByRole('button',{name:'Start session'}).click()
    const mobility = page.getByRole('region',{name:'Guided mobility session'})
    for (let i=0;i<20;i++) {
      const next = mobility.getByRole('button',{name:/^Complete (side|movement)$/})
      if (!await next.count()) break
      await next.click()
    }
    await mobility.getByRole('button',{name:'Finish & save'}).click()
    await page.getByText('Mobility session saved.').waitFor()
    await page.reload()
    await nav(page,width)('Workouts')
    await page.getByRole('button',{name:'Tuesday, Done'}).waitFor()
    await nav(page,width)('Progress')
    await page.getByText('Movements and loads',{exact:true}).waitFor()
    const saved = await page.evaluate(id => ({
      workout: JSON.parse(localStorage.getItem('fitogether-logs')),
      programs: JSON.parse(localStorage.getItem(`fitogether-programs-v1:${id}`)),
      mobility: JSON.parse(localStorage.getItem(`fitogether-mobility-v1:${id}`)),
      overflow: document.documentElement.scrollWidth > innerWidth,
    }),member)
    assert.equal(saved.workout.length,1)
    assert.equal(saved.workout[0].memberId,member)
    assert.equal(saved.mobility.length,1)
    assert.equal(saved.workout[0].programId,saved.programs.find(program => program.status === 'active').id)
    assert.equal(saved.workout[0].execution.movements[0].sets[0].status,'completed')
    if (primary) assert.ok(saved.workout[0].execution.movements.some(movement => movement.sets.some(set => set.status === 'completed' && set.unit === 'seconds')))
    assert.equal(saved.overflow,false)
    assert.deepEqual(errors,[])
    results.push({member,program:saved.workout[0].programId,split:saved.programs[0].settingsSnapshot.split})
    console.log(`${width}px ${member}: profile, program, schedule, guide, draft, workout and mobility passed`)
    await page.close()
  }
  assert.notEqual(results[0].program,results[1].program)
  assert.notEqual(results[0].split,results[1].split)
} finally {
  await browser.close()
}
