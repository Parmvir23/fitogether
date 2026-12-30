/* global localStorage */
import assert from 'node:assert/strict'
import process from 'node:process'
import console from 'node:console'
import { chromium } from 'playwright'

const url = process.argv[2] ?? 'http://127.0.0.1:5190/'
const browser = await chromium.launch()
try {
  for (const [width,member] of [[390,'you'],[1440,'wife']]) {
    const page = await browser.newPage({viewport:{width,height:880},timezoneId:'America/Los_Angeles'})
    page.setDefaultTimeout(8000)
    const errors = []
    page.on('pageerror',error => errors.push(error.message))
    await page.clock.setFixedTime(new Date('2026-12-18T20:00:00Z'))
    await page.goto(url)
    await page.evaluate(async profile => {
      const { generateTrainingProgram, programWeekPlans } = await import('/src/trainingProgram.ts')
      const { defaultPreferences } = await import('/src/training.ts')
      const { newMovement } = await import('/src/workoutPerformance.ts')
      const prefs = {...defaultPreferences,trainingDays:[1,3],weeklyFrequency:2,equipment:['dumbbells','band'],minutes:40,
        progression:{pace:'standard',weightUnit:'lb',weights:[10,11,15],bands:[]}}
      const program = {...generateTrainingProgram(prefs,[],profile,'browser-adaptive',new Date(2026,11,7,12)).program,status:'active'}
      const logs = [7,9,14,16].map(date => {
        const completedAt = new Date(2026,11,date,12)
        const plan = programWeekPlans(program,completedAt)[completedAt.getDay()]
        const movements = plan.exercises.map(exercise => {
          const movement = newMovement(exercise)
          return {...movement,resolved:true,sets:movement.sets.map(set=>({...set,status:'completed',amount:movement.target.max,
            right:movement.target.perSide ? movement.target.max : undefined,
            weight:set.resistance === 'weight' ? 10 : undefined,band:set.resistance === 'band' ? 'Yellow' : undefined,
            controlled:true,sensation:'none',rir:3,
          }))}
        })
        return {id:`fixture-${date}`,memberId:'you',programId:program.id,programVersion:1,workoutId:plan.id,completedAt:completedAt.toISOString(),
          workoutKind:'strength',execution:{version:1,plan,movements,sensation:'none'}}
      })
      localStorage.setItem('fitogether-member',profile)
      localStorage.setItem('fitogether-private-profiles',JSON.stringify({[profile]:{age:null,completed:true}}))
      localStorage.setItem('fitogether-training-preferences',JSON.stringify({[profile]:prefs}))
      localStorage.setItem(`fitogether-programs-v1:${profile}`,JSON.stringify([program]))
      localStorage.setItem('fitogether-logs',JSON.stringify(logs))
    },member)
    await page.reload()
    await page.getByRole('button',{name:'Open review'}).click()
    await page.getByRole('heading',{name:'Weekly training review'}).waitFor()
    const options = page.getByRole('combobox',{name:'Change for Goblet squat',exact:true})
    if (member === 'wife') {
      await page.getByText('No logged performance for this version yet.').first().waitFor()
      assert.equal(await options.getByRole('option',{name:'11 lb per implement'}).count(),0)
    } else {
      const before = await page.evaluate(()=>localStorage.getItem('fitogether-logs'))
      await options.selectOption({label:'11 lb per implement'})
      const apply = page.getByRole('button',{name:'Apply selected changes'})
      await apply.evaluate(button=>{button.click();button.click()})
      await page.getByRole('heading',{name:'Changes scheduled'}).waitFor()
      await page.reload()
      await page.getByRole('button',{name:'Open review'}).click()
      await page.getByRole('heading',{name:'Changes scheduled'}).waitFor()
      await page.getByRole('button',{name:'Undo scheduled changes'}).click()
      await page.getByRole('heading',{name:'Previous plan restored'}).waitFor()
      const state = await page.evaluate(()=>({
        programs:JSON.parse(localStorage.getItem('fitogether-programs-v1:you')),
        history:localStorage.getItem('fitogether-logs'),
      }))
      assert.equal(state.programs.length,3)
      assert.equal(state.programs.filter(program=>program.status==='active').length,1)
      const revision = state.programs.find(program => program.version === 2)
      assert.equal(revision.weeks[1].sessions[0].exercises[0].progressionTarget,undefined)
      assert.equal(revision.weeks[2].sessions[0].exercises[0].progressionTarget.load.value,11)
      assert.equal(state.history,before)
    }
    assert.deepEqual(errors,[])
    assert.equal(await page.evaluate(()=>globalThis.document.documentElement.scrollWidth>globalThis.innerWidth),false)
    console.log(`${width}px ${member}: independent adaptive review passed`)
    await page.close()
  }
} finally {
  await browser.close()
}
