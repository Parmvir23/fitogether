import { catalogById } from './catalog'
import { uniqueWorkoutHistory } from './adaptiveProgression'
import type { ExerciseKind, MemberId, WorkoutLog } from './domain'
import type { MobilityLog } from './mobility'
import { weekStart } from './training'
import { localDateKey, programWeekPlans, type TrainingProgram } from './trainingProgram'
import { completedSets, isWorkoutExecution, type MovementResult, type ResultUnit, type SetResult } from './workoutPerformance'

export type DateRange = { start:string; end:string }
export const amountUnits: Record<ResultUnit,string> = {reps:'reps',seconds:'seconds',steps:'steps',metres:'metres'}
export const kinds: Record<ExerciseKind | 'unknown',string> = {
  strength:'Strength',mobility:'Mobility',cardio:'Conditioning',balance:'Balance',recovery:'Recovery',unknown:'Type unrecorded',
}
export function datePlus(day: string, offset: number) {
  const date = new Date(day+'T12:00:00')
  date.setDate(date.getDate()+offset)
  return localDateKey(date)
}
export function inRange(day: string, range: DateRange) { return day >= range.start && day <= range.end }
export function dayLabel(day: string, withYear = false) {
  return new Date(day+'T12:00:00').toLocaleDateString(undefined,{month:'short',day:'numeric',...(withYear ? {year:'numeric'} : {})})
}
export interface ActualMovement {day:string;log:WorkoutLog;result:MovementResult;sets:SetResult[]}
type Frequency = Record<ExerciseKind | 'unknown',number>
const frequency = (): Frequency => ({strength:0,mobility:0,cardio:0,balance:0,recovery:0,unknown:0})
type Week = Frequency & {day:string;sets:number;reps:number;planned:number;completed:number}
export type PlannedResult = {day:string;id:string;title:string;status:'Completed'|'Partial'|'Logged · detail unavailable'|'Missed'|'Upcoming'}
type Publication = {program:TrainingProgram;effective:string;order:string}

function publications(programs: TrainingProgram[], today: string): Publication[] {
  return programs.flatMap(program => {
    if (program.status === 'draft') return []
    const stamp = program.activatedAt ? new Date(program.activatedAt) : undefined
    const published = stamp && Number.isFinite(+stamp) ? localDateKey(stamp) : undefined
    const effective = program.revision?.effectiveOn ?? published ?? (program.status === 'active' ? today : undefined)
    if (!effective) return []
    return [{program,effective,order:published ? stamp!.toISOString() : program.revision ? effective+'T00:00:00Z' : today+'T23:59:59Z'}]
  }).sort((a,b) => b.order.localeCompare(a.order) || b.program.version-a.program.version)
}

export function plannedWorkouts(programs: TrainingProgram[], logs: WorkoutLog[], range: DateRange, today: string) {
  const timeline = publications(programs,today)
  const linked = new Map(logs.map(log => [log.workoutId,log]))
  const rows: PlannedResult[] = []
  const cache = new Map<string,ReturnType<typeof programWeekPlans>>()
  for (let day=range.start; day<=range.end; day=datePlus(day,1)) {
    const published = timeline.find(item => item.effective <= day)
    if (!published) continue
    const date = new Date(day+'T12:00:00')
    const key = published.program.id + localDateKey(weekStart(date))
    let plans = cache.get(key)
    if (!plans) {plans = programWeekPlans(published.program,date);cache.set(key,plans)}
    const planned = plans[date.getDay()]!
    if (!planned.exercises.length) continue
    const log = linked.get(planned.id)
    const matched = log?.programId === published.program.id && log?.programVersion === published.program.version ? log : undefined
    let status: PlannedResult['status'] = day >= today ? 'Upcoming' : 'Missed'
    if (matched) {
      status = isWorkoutExecution(matched.execution) ? (
        matched.execution.movements.every(move => move.resolved &&
          completedSets(move).filter(set => set.prescribed).length >= move.target.count &&
          move.sets.filter(set => set.prescribed).every(set => set.status === 'completed')) ? 'Completed' : 'Partial'
      ) : 'Logged · detail unavailable'
    } else if (log) {
      // During a program transition, another saved prescription can share the same
      // calendar slot. Keep its history without claiming this prescription was done.
      status = 'Logged · detail unavailable'
    }
    rows.push({day,id:planned.id,title:planned.title,status})
  }
  return rows
}

export function trainingMetrics(logs: WorkoutLog[], mobility: MobilityLog[], programs: TrainingProgram[], member: MemberId, range: DateRange, now:Date) {
  const today = localDateKey(now)
  const all = uniqueWorkoutHistory(logs,member,now)
  const filtered = all.filter(log => inRange(localDateKey(new Date(log.completedAt)),range))
  const mobilityInRange = mobility.filter(log => log.day <= today && inRange(log.day,range))
  const planned = plannedWorkouts(programs,all,range,today)
  const sessions = frequency()
  const patterns: Record<string,number> = {}
  const actual: ActualMovement[] = []
  const weeks = new Map<string,Week>()
  const getWeek = (day:string) => {
    const monday = localDateKey(weekStart(new Date(day+'T12:00:00')))
    let week = weeks.get(monday)
    if (!week) {week = {...frequency(),day:monday,sets:0,reps:0,planned:0,completed:0}; weeks.set(monday,week)}
    return week
  }
  for (let week=localDateKey(weekStart(new Date(range.start+'T12:00:00')));week<=range.end;week=datePlus(week,7)) getWeek(week)
  for (const log of filtered) {
    const date = localDateKey(new Date(log.completedAt))
    const week = getWeek(date)
    const execution = isWorkoutExecution(log.execution) ? log.execution : undefined
    const kind = log.workoutKind ?? execution?.plan.kind ?? 'unknown'
    sessions[kind]++
    week[kind]++
    for (const result of execution?.movements ?? []) {
      const sets = completedSets(result)
      if (!sets.length) continue
      actual.push({day:date,log,result,sets})
      const pattern = result.exercise.details?.pattern ?? catalogById.get(result.exercise.id)?.local?.details?.pattern ?? 'unclassified'
      patterns[pattern] = (patterns[pattern] ?? 0) + sets.length
      if (result.exercise.kind !== 'strength') continue
      week.sets += sets.length
      for (const set of sets) if (set.unit === 'reps') week.reps += set.amount! + (result.target.perSide ? set.right ?? 0 : 0)
    }
  }
  for (const log of mobilityInRange) { sessions.mobility++;getWeek(log.day).mobility++ }
  for (const slot of planned) if (slot.status !== 'Upcoming') {
    const week = getWeek(slot.day)
    week.planned++
    if (slot.status === 'Completed') week.completed++
  }
  const confirmed = planned.filter(slot => slot.status === 'Completed').length
  const due = planned.filter(slot => slot.status !== 'Upcoming' && slot.status !== 'Logged · detail unavailable').length
  const unscored = planned.filter(slot=>slot.status === 'Logged · detail unavailable').length
  return {filtered,mobility:mobilityInRange,actual,planned,sessions,patterns,confirmed,due,unscored,weeks:[...weeks.values()].sort((a,b)=>a.day.localeCompare(b.day))}
}

export type TrendMetric = ResultUnit | 'load'
export type Side = 'left' | 'right' | 'both'
function loadKg(set:SetResult) {
  return set.weight === undefined ? undefined : Math.round(set.weight * (set.weightUnit === 'lb' ? 0.45359237 : 1) * 1000) / 1000
}
export interface Series {
  key:string; label:string; metric:TrendMetric; side:Side; verified:boolean
  points: Array<{day:string;value:number}>
}
export function comparableSeries(values: ActualMovement[]): Series[] {
  const series = new Map<string, {label:string;metric:TrendMetric;side:Side;verified:boolean;points:Map<string,number>}>()
  const add = (metric: TrendMetric, side: Side, label: string, day: string, value: number, verified:boolean) => {
    const key = JSON.stringify([metric,side,label])
    let group = series.get(key)
    if (!group) {group = {label,side,metric,verified,points:new Map()};series.set(key,group)}
    group.points.set(day,Math.max(group.points.get(day) ?? -Infinity,value))
  }
  for (const entry of values) for (const set of entry.sets) {
    const weight = loadKg(set)
    const verified = set.resistance !== 'assisted' && (set.resistance !== 'weight' || set.implements === 1 || set.implements === 2)
    const count = set.implements ? `${set.implements} used together` : 'implement count unrecorded'
    const loadLabel = set.resistance === 'weight' ? `${weight} kg per implement · ${count}`
      : set.resistance === 'band' ? `Band: ${set.band?.trim().toLowerCase()}` : set.resistance === 'assisted' ? 'Assisted' : 'Bodyweight'
    const sides: Side[] = entry.result.target.perSide ? ['left','right'] : ['both']
    for (const side of sides) {
      const value = side === 'right' ? set.right : set.amount
      if (value === undefined) continue
      add(set.unit,side,loadLabel,entry.day,value,verified)
      if (set.resistance === 'weight' && weight !== undefined) {
        add('load',side,`${value} ${amountUnits[set.unit]} · ${count}`,entry.day,weight,verified)
      }
    }
  }
  return [...series.entries()].map(([key,group])=>({...group,key,points:[...group.points].sort(([a],[b])=>a.localeCompare(b)).map(([day,value])=>({day,value}))}))
}
