import { describe, expect, it } from 'vitest'
import { catalogById } from './catalog'
import type { Exercise, WorkoutLog } from './domain'
import type { MobilityLog } from './mobility'
import { defaultPreferences } from './training'
import { comparableSeries, plannedWorkouts, trainingMetrics } from './trainingMetrics'
import { reportRange } from './TrainingProgress'
import { copyProgramDraft, generateTrainingProgram, programWeekPlans } from './trainingProgram'
import { describeSet, newMovement, type SetResult } from './workoutPerformance'

const date = (day:string) => new Date(day+'T12:00:00')
const full = {start:'2026-12-07',end:'2026-12-18'}
const exercise = {...catalogById.get('dumbbell-row')!.local!, prescription:'1 × 8 each side'} as Exercise
const generate = () => ({...generateTrainingProgram(defaultPreferences,[],'you','report',date('2026-12-07')).program!,
  status:'active' as const,activatedAt:date('2026-12-08').toISOString()})
function workout(day:string, patch:Partial<SetResult>={}, extra:Partial<WorkoutLog>={}): WorkoutLog {
  const drafted = newMovement(exercise)
  const set = {...drafted.sets[0]!,status:'completed' as const,amount:8,right:7,weight:10,weightUnit:'kg' as const,implements:1 as const,...patch}
  const workoutId = 'workout-'+day
  return {id:workoutId,memberId:'you',workoutId,completedAt:date(day).toISOString(),workoutKind:'strength',
    execution:{version:1,plan:{id:workoutId,title:'Row',kind:'strength',duration:20,focus:'Back',day:1,exercises:[exercise]},
      movements:[{...drafted,resolved:true,sets:[set]}]},...extra}
}

describe('training reporting calculations',()=>{
  it('validates dates and restricts inclusive custom ranges',()=>{
    expect(reportRange({preset:'28',start:'',end:''},'2026-12-28')).toEqual({start:'2026-12-01',end:'2026-12-28'})
    expect(reportRange({preset:'custom',start:'2026-02-30',end:'2026-03-05'},'2026-12-28')).toBeUndefined()
    expect(reportRange({preset:'custom',start:'2025-12-01',end:'2026-12-28'},'2026-12-28')).toBeUndefined()
  })

  it('counts one unilateral set, both measured rep totals, and only actual eligible dates and member',()=>{
    const logged = workout('2026-12-08')
    const copied = {...logged,id:'retry'}
    const other = workout('2026-12-09',{}, {memberId:'wife'})
    const moved = workout('2026-12-09',{status:'skipped'})
    const older: WorkoutLog = { id:'legacy',memberId:'you',workoutId:'legacy',completedAt:date('2026-12-10').toISOString(),performance:[{exerciseId:exercise.id,sets:8,amount:8,unit:'reps',weightUnit:'lb'}]}
    const future = workout('2026-12-18',{}, {completedAt:new Date(2026,11,18,18).toISOString()})
    const routine:MobilityLog = {id:'m',type:'hips',day:'2026-12-09',minutes:5,regions:['hips'],exerciseIds:['dead-bug'],completedAt:date('2026-12-09').toISOString()}
    const report = trainingMetrics([logged,copied,other,moved,older,future],[routine],[],'you',full,date('2026-12-18'))
    expect(report.sessions).toMatchObject({strength:2,mobility:1,unknown:1})
    expect(report.weeks[0]).toMatchObject({sets:1,reps:15})
    expect(Object.values(report.patterns)).toEqual([1])
    expect(report.actual).toHaveLength(1)
  })

  it('separates sides, load setups and exact rep targets without doubling the per-implement measure',()=>{
    const logs = [workout('2026-12-08'),workout('2026-12-09',{weight:11}),workout('2026-12-10',{implements:2}),
      workout('2026-12-11',{implements:undefined}),workout('2026-12-12',{amount:9,right:5})]
    const metrics = trainingMetrics(logs,[],[],'you',full,date('2026-12-18'))
    const series = comparableSeries(metrics.actual)
    const left8 = series.find(group=>group.metric==='load' && group.side==='left' && group.label==='8 reps · 1 used together')
    expect(left8?.points.map(point=>point.value)).toEqual([10,11])
    expect(series.find(group=>group.metric==='load' && group.side==='right' && group.label==='7 reps · 1 used together')?.points).toHaveLength(2)
    expect(series.find(group=>group.label.includes('count unrecorded'))?.verified).toBe(false)
    expect(series.find(group=>group.metric==='load' && group.side==='left' && group.label==='8 reps · 2 used together')?.points[0]?.value).toBe(10)
    const last = logs[2]!.execution!.movements[0]!
    expect(describeSet(last.sets[0]!,last.target)).toContain('10 kg per implement (20 kg combined)')
  })

  it('does not compare time, distance or band tension groups against repetition results',()=>{
    const logs = [workout('2026-12-08',{resistance:'band',band:'Red'}),workout('2026-12-09',{resistance:'band',band:'Blue'})]
    const series = comparableSeries(trainingMetrics(logs,[],[],'you',full,date('2026-12-18')).actual)
    expect(series.every(item=>item.metric==='reps' && item.points.length===1)).toBe(true)
    expect(new Set(series.map(item=>item.label))).toEqual(new Set(['Band: red','Band: blue']))
  })

  it('uses actual publication boundaries and records partial and unknown completions separately',()=>{
    const program = generate()
    const wed = programWeekPlans(program,date('2026-12-09'))[3]!
    const friday = programWeekPlans(program,date('2026-12-11'))[5]!
    const partial = workout('2026-12-09',{status:'skipped'},{workoutId:wed.id,programId:program.id,programVersion:program.version})
    partial.execution!.plan.id = wed.id
    const old = {...workout('2026-12-11'),workoutId:friday.id,programId:program.id,programVersion:program.version,execution:undefined}
    const rows = plannedWorkouts([program],[partial,old],full,'2026-12-18')
    expect(rows.some(row=>row.day==='2026-12-07')).toBe(false)
    expect(rows.find(row=>row.day==='2026-12-09')?.status).toBe('Partial')
    expect(rows.find(row=>row.day==='2026-12-11')?.status).toBe('Logged · detail unavailable')
    expect(rows.find(row=>row.day==='2026-12-18')?.status).toBe('Upcoming')
  })

  it('does not retroactively apply revisions or resurrect them after a replacement',()=>{
    const base = {...generate(),status:'archived' as const}
    const revision = {...copyProgramDraft(base,'future',2),status:'archived' as const,activatedAt:date('2026-12-10').toISOString(),
      revision:{parentId:base.id,effectiveOn:'2026-12-14',kind:'review' as const,evidenceIds:[]}}
    const replacement = {...copyProgramDraft(base,'replacement',3),status:'active' as const,activatedAt:date('2026-12-11').toISOString()}
    revision.weeks[1]!.sessions.forEach(session=>{session.title='Obsolete future revision'})
    replacement.weeks[1]!.sessions.forEach(session=>{session.title='New plan'})
    const rows = plannedWorkouts([base,revision,replacement],[],full,'2026-12-18')
    expect(rows.find(row=>row.day==='2026-12-09')?.title).not.toBe('New plan')
    expect(rows.find(row=>row.day==='2026-12-14')?.title).toBe('New plan')
    expect(rows.some(row=>row.title==='Obsolete future revision')).toBe(false)
  })
})
