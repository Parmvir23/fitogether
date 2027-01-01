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

async function checkRegeneration() {
  const width = 393
  const member = 'parent-a'
  const {page,errors} = await newProfile(member,width)
  await page.setViewportSize({width,height:852})
  const open = nav(page,width)
  await open('Workouts')
  await page.getByRole('button',{name:'Build program'}).click()
  await page.getByRole('button',{name:'Build draft'}).click()
  await page.getByText('Draft saved. Review the schedule before activating it.').waitFor()
  await page.getByRole('tab',{name:'Week 3'}).click()
  await page.locator('.program-day').getByText('Fri',{exact:true}).click()

  const edit = async () => {
    await page.getByRole('button',{name:'Edit training profile'}).click()
    await page.getByRole('heading',{name:'Settings & profile.'}).waitFor()
  }
  const back = page.getByRole('button',{name:'Back to workout program'})
  const save = async () => {
    await page.getByRole('button',{name:'Save preferences'}).click()
    await page.getByText('Training profile saved.').waitFor()
  }
  const split = page.getByRole('combobox',{name:'Workout split'})
  await edit()
  await page.getByRole('checkbox',{name:'Monday',exact:true}).uncheck()
  page.once('dialog', dialog => dialog.dismiss())
  await back.click()
  assert.equal(await page.getByRole('checkbox',{name:'Monday',exact:true}).isChecked(),false)
  for (const day of ['Thursday','Saturday','Sunday']) await page.getByRole('checkbox',{name:day,exact:true}).check()
  await split.selectOption('full')
  await save()
  await back.click()
  await page.getByText(/Wednesday .* Thursday .* same muscles back to back/).waitFor()
  const regenerate = page.getByRole('button',{name:'Regenerate draft'})
  assert.equal(await regenerate.isDisabled(),true)
  assert.equal(await page.getByRole('heading',{name:'Weekly schedule'}).count(),0)

  await edit()
  await split.selectOption('upperLower')
  await save()
  await back.click()
  await regenerate.click()
  await page.getByText('Draft regenerated and saved.').waitFor()
  assert.equal(await page.getByRole('tab',{name:'Week 3',selected:true}).count(),1)
  assert.match(await page.locator('.program-day[aria-pressed=true]').innerText(),/^Fri/)
  const sessions = await page.locator('.program-day').filter({hasNotText:'Rest day'}).locator('.program-day-name').allTextContents()
  assert.deepEqual(sessions,['Wed','Thu','Fri','Sat','Sun'])
  const notes = page.getByRole('heading',{name:'Plan notes'})
  await notes.waitFor()
  assert.equal(await page.getByText(/leave out rows and pulldowns/).count(),1)
  assert.equal(await page.getByRole('button',{name:'Activate program'}).isEnabled(),true)
  assert.ok(await regenerate.evaluate(node => node.getBoundingClientRect().height >= 44))
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),false)
  await regenerate.click()
  await page.getByText('Draft regenerated and saved.').waitFor()
  if (process.env.FITOGETHER_SCREENSHOTS) {
    await regenerate.scrollIntoViewIfNeeded()
    await page.screenshot({path:`${process.env.FITOGETHER_SCREENSHOTS}/mobile-program.png`,animations:'disabled',scale:'css'})
  }
  const saved = () => page.evaluate(id => JSON.parse(localStorage.getItem(`fitogether-programs-v1:${id}`)),member)
  assert.equal((await saved()).length,1)

  await page.getByRole('button',{name:'Activate program'}).click()
  await page.getByText('Program activated for this profile.').waitFor()
  const previous = (await saved()).find(program => program.status === 'active')
  await regenerate.click()
  await page.getByText('Draft regenerated and saved.').waitFor()
  const programs = await saved()
  assert.deepEqual(programs.find(program => program.status === 'active'),previous)
  assert.notEqual(programs.find(program => program.status === 'draft').id,previous.id)
  assert.deepEqual(errors,[])
  console.log('393px: return navigation, unsaved edit guard, five-day regeneration, recovery conflict, advisory and single draft passed')
  await page.close()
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
    const title = await card.getByRole('heading',{level:2}).innerText()
    const exercises = card.getByRole('list',{name:'Session exercises'})
    const firstGuide = exercises.getByRole('button',{name:/^Open guide for/}).first()
    await firstGuide.waitFor()
    const listedWorkoutExercises = await exercises.locator('li strong').allTextContents()
    assert.equal(listedWorkoutExercises.length, Number((await card.locator('.workout-card-facts').innerText()).match(/(\d+) exercises/)?.[1]))
    await firstGuide.click()
    const workoutGuide = page.getByRole('dialog',{name:listedWorkoutExercises[0]})
    await workoutGuide.waitFor()
    await page.keyboard.press('Escape')
    await workoutGuide.waitFor({state:'hidden'})
    await nav(page,width)('Today')
    assert.equal(await page.locator('.quest-hero h2').innerText(),title)
    await nav(page,width)('Calendar')
    assert.equal(await page.locator('.agenda-row').first().locator('strong').innerText(),title)
    const futureDay = page.locator('.month-day').filter({has:page.getByText('29',{exact:true})})
    assert.equal(await futureDay.locator('.calendar-sr').textContent(),title)
    assert.equal(await page.locator('.month-day').filter({has:page.getByText('22',{exact:true})}).locator('.calendar-key').count(),0)
    await page.locator('.agenda-row').first().getByRole('button',{name:`Start ${title}`}).click()

    const workout = page.getByRole('dialog',{name:title})
    const firstExercise = await workout.locator('.guided-content h3').innerText()
    assert.equal(listedWorkoutExercises[0],firstExercise)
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
    const movementList = page.getByRole('list',{name:'Session movements'})
    await movementList.getByRole('button',{name:/^Open guide for/}).first().waitFor()
    await page.getByRole('button',{name:'Wrists and Hands'}).click()
    await page.getByRole('button',{name:'3 min',exact:true}).click()
    assert.equal(await page.getByRole('button',{name:'3 min',exact:true}).getAttribute('aria-pressed'),'true')
    await page.getByRole('button',{name:'Movement type',exact:true}).click()
    await page.getByRole('button',{name:'Static stretching',exact:true}).click()
    assert.match(await movementList.innerText(), /Static stretching/)
    await page.getByRole('button',{name:'Body areas',exact:true}).click()
    await page.getByRole('checkbox',{name:'Wrists',exact:true}).uncheck()
    await page.getByRole('checkbox',{name:'Hands',exact:true}).uncheck()
    assert.equal(await movementList.count(),0)
    assert.ok(await page.getByRole('button',{name:'Start session'}).isDisabled())
    await page.getByRole('button',{name:'Use routine defaults'}).click()
    await movementList.waitFor()
    await page.getByRole('button',{name:'Equipment & support',exact:true}).click()
    await page.getByRole('checkbox',{name:'Wall',exact:true}).uncheck()
    await page.getByRole('button',{name:'Before training',exact:true}).click()
    assert.equal(await movementList.count(),0)
    await page.getByRole('button',{name:'After training',exact:true}).click()
    await movementList.waitFor()
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),false)
    const adaptation = movementList.getByText('Adapt this exercise',{exact:true}).first()
    assert.equal(await movementList.locator('details details').count(),0)
    await adaptation.click()
    const favorite = movementList.getByRole('button',{name:'Mark favorite',exact:true})
    await favorite.waitFor()
    await adaptation.click()
    await favorite.waitFor({state:'hidden'})
    const firstMovement = await movementList.locator('li strong').first().innerText()
    await page.getByRole('button',{name:'Start session'}).click()
    const mobility = page.getByRole('region',{name:'Guided mobility session'})
    await mobility.getByRole('heading',{name:firstMovement,exact:true}).waitFor()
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
  await checkRegeneration()
} finally {
  await browser.close()
}
