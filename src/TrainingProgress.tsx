import { weekStart } from './training'
import { useId, useMemo, useState } from 'react'
import { PlayerPanel } from './GameUI'
import { catalogById } from './catalog'
import type { FamilyMember, WorkoutLog } from './domain'
import type { AvatarId } from './avatars'
import type { gameProgress } from './game'
import type { MobilityLog } from './mobility'
import { describeSet, isWorkoutExecution } from './workoutPerformance'
import { localDateKey, programWeekPlans, type TrainingProgram } from './trainingProgram'
import {
  amountUnits, comparableSeries, datePlus, dayLabel, inRange, trainingMetrics,
  type DateRange, type Series, type TrendMetric,
} from './trainingMetrics'
import './training-progress.css'

export type RangePreset = '28' | '84' | '180' | 'custom'
export interface ReportPeriod {preset:RangePreset;start:string;end:string}
export const defaultReportPeriod: ReportPeriod = {preset:'28',start:'',end:''}
export function reportRange(period:ReportPeriod,today:string): DateRange | undefined {
  if (period.preset !== 'custom') return {start:datePlus(today,1-Number(period.preset)),end:today}
  const valid = (day: string) => /^\d{4}-\d{2}-\d{2}$/.test(day) && datePlus(day,0) === day
  if (!valid(period.start) || !valid(period.end) ||
    period.end < period.start || period.end > today || period.start < datePlus(period.end,-365)) return
  return {start:period.start,end:period.end}
}

export function TrainingRangeControl({period,today,onChange}: {period:ReportPeriod;today:string;onChange:(period:ReportPeriod)=>void}) {
  return <div className="training-range">
    <label>Training date range<select value={period.preset} onChange={event => {
      const preset = event.target.value as RangePreset
      const previous = reportRange(period,today) ?? {start:datePlus(today,-27),end:today}
      onChange({preset,...previous})
    }}>
      <option value="28">Last 4 weeks</option><option value="84">Last 12 weeks</option><option value="180">Last 180 days</option>
      <option value="custom">Custom dates</option>
    </select></label>
    {period.preset === 'custom' && <>
      <label>From<input type="date" max={period.end || today} value={period.start} onChange={event => onChange({...period,start:event.target.value})}/></label>
      <label>Through<input type="date" min={period.start || undefined} max={today} value={period.end} onChange={event => onChange({...period,end:event.target.value})}/></label>
    </>}
  </div>
}

export function TrainingSummary({metrics,range,onOpen}: {
  metrics:ReturnType<typeof trainingMetrics>;range:DateRange;onOpen?:()=>void
}) {
  const heading = useId()
  const {sessions,due,confirmed,unscored} = metrics
  const strengthSets = metrics.weeks.reduce((count,week)=>count+week.sets,0)
  return <section className="settings-section training-summary" aria-labelledby={heading}>
    <div className="training-section-head"><div><h2 id={heading}>{onOpen ? 'Your private training report' : 'Training summary'}</h2>
      <p>{dayLabel(range.start,true)} – {dayLabel(range.end,true)}</p></div>
      {onOpen && <button className="secondary-button" onClick={onOpen}>View training progress</button>}</div>
    <dl className="training-stat-grid">
      <div><dt>Strength sessions</dt><dd>{sessions.strength}</dd></div>
      <div><dt>Mobility sessions</dt><dd>{sessions.mobility}</dd></div>
      <div><dt>Conditioning sessions</dt><dd>{sessions.cardio}</dd></div>
      <div><dt>Recorded strength sets</dt><dd>{strengthSets}</dd></div>
      <div><dt>Completed of assessable workouts</dt><dd>{due ? `${confirmed} / ${due}` : '—'}</dd></div>
    </dl>
    <p>Mobility includes standalone routines. Balance: {sessions.balance} · Recovery: {sessions.recovery} · Type unrecorded: {sessions.unknown}.</p>
    {unscored > 0 && <p>{unscored} scheduled {unscored === 1 ? 'workout has' : 'workouts have'} a log without comparable completion detail.</p>}
    {!due && <p>No assessable scheduled workouts in this range.</p>}
  </section>
}

const metricLabels: Record<TrendMetric,string> = {...amountUnits,reps:'Repetitions',seconds:'Duration',steps:'Steps',metres:'Distance',load:'Resistance'}
const metricUnit = (metric:TrendMetric) => metric === 'load' ? 'kg per implement' : amountUnits[metric]

function Trend({series}: {series:Series}) {
  const desc = useId()
  const {points,metric} = series
  const max = Math.max(...points.map(point=>point.value))
  const min = Math.min(...points.map(point=>point.value))
  const extent = max-min || 1
  const position = (day:string) => new Date(day+'T12:00:00Z').getTime()
  const start = position(points[0]!.day)
  const difference = position(points[points.length-1]!.day)-start || 1
  const plotted = points.map(point=>({x:8+(position(point.day)-start)*404/difference,y:100-(point.value-min)*90/extent,...point}))
  const [shown,setShown] = useState(10)
  return <figure className="training-trend">
    <figcaption id={desc}>Daily best · {metricUnit(metric)} · {series.side === 'both' ? 'Bilateral' : `${series.side} side`}</figcaption>
    {points.length > 1 && series.verified ? <svg viewBox="0 0 420 110" role="img" aria-labelledby={desc}>
      <polyline points={plotted.map(point=>`${point.x},${point.y}`).join(' ')} fill="none" stroke="currentColor" strokeWidth="2.5" vectorEffect="non-scaling-stroke"/>
      {plotted.map(point=><circle key={point.day} cx={point.x} cy={point.y} r={points.length > 35 ? 2 : 3} fill="currentColor"><title>{point.day}: {point.value} {metricUnit(metric)}</title></circle>)}
    </svg> : !series.verified ? <p>Setup details are missing. The dated values are shown below without a trend line.</p> : <p>One comparable day logged. More dates are needed to show a trend.</p>}
    <p>{dayLabel(points[0]!.day)} – {dayLabel(points[points.length-1]!.day)}</p>
    <details><summary>Data table</summary>
      <table><thead><tr><th scope="col">Day</th><th scope="col">{metricUnit(metric)}</th></tr></thead>
        <tbody>{[...points].reverse().slice(0,shown).map(point=><tr key={point.day}><td>{dayLabel(point.day,true)}</td><td>{point.value}</td></tr>)}</tbody>
      </table>
      {shown < points.length && <button className="secondary-button" onClick={()=>setShown(value=>value+20)}>Show more dates</button>}
    </details>
  </figure>
}

function ExerciseHistory({metrics}: {metrics:ReturnType<typeof trainingMetrics>}) {
  const catalog = useMemo(()=>{
    const names = new Map<string,string>()
    for (const item of metrics.actual) names.set(item.result.exercise.id,item.result.exercise.name)
    for (const row of metrics.filtered) if (!isWorkoutExecution(row.execution)) {
      for (const id of [...row.exerciseIds ?? [],...(row.performance ?? []).map(entry=>entry.exerciseId)]) {
        if (!names.has(id)) names.set(id,catalogById.get(id)?.name ?? id)
      }
    }
    return [...names.entries()].sort((a,b)=>a[1].localeCompare(b[1]))
  },[metrics])
  const [exercise,setExercise] = useState('')
  const id = catalog.some(([key])=>key===exercise) ? exercise : catalog[0]?.[0]
  const [metric,setMetric] = useState<TrendMetric>('load')
  const [side,setSide] = useState<'left'|'right'|'both'>('both')
  const [group,setGroup] = useState('')
  const [shown,setShown] = useState(8)
  const actual = useMemo(()=>metrics.actual.filter(item=>item.result.exercise.id === id),[metrics,id])
  const series = useMemo(()=>comparableSeries(actual),[actual])
  const metricsAvailable = [...new Set(series.map(item=>item.metric))]
  const currentMetric = metricsAvailable.includes(metric) ? metric : metricsAvailable[0]
  const sides = [...new Set(series.filter(item=>item.metric===currentMetric).map(item=>item.side))]
  const currentSide = sides.includes(side) ? side : sides[0]
  const choices = series.filter(item=>item.metric===currentMetric && item.side===currentSide)
    .sort((a,b)=>b.points.length-a.points.length || a.label.localeCompare(b.label))
  const selected = choices.find(item=>item.key===group) ?? choices[0]
  const record = selected?.points.reduce((best,point)=>point.value>best.value ? point : best)
  const legacy = metrics.filtered.filter(log => !isWorkoutExecution(log.execution) &&
    (log.exerciseIds?.includes(id ?? '') || log.performance?.some(item=>item.exerciseId === id)))
  const reset = () => {setGroup('');setShown(8)}
  return <section className="settings-section" aria-labelledby="exercise-history">
    <h2 id="exercise-history">Movements and loads</h2>
    <p>Compare one exercise, one side and one setup at a time.</p>
    {!catalog.length ? <p>Log a workout to see exercise history here.</p> : <>
      <div className="training-range">
        <label>Exercise<select value={id} onChange={event=>{setExercise(event.target.value);reset()}}>
          {catalog.map(([id,name])=><option key={id} value={id}>{name}</option>)}
        </select></label>
        {metricsAvailable.length > 0 && <label>Metric<select value={currentMetric} onChange={event=>{setMetric(event.target.value as TrendMetric);setGroup('')}}>
          {metricsAvailable.map(value=><option key={value} value={value}>{metricLabels[value]}</option>)}
        </select></label>}
        {sides.length > 1 && <label>Side<select value={currentSide} onChange={event=>{setSide(event.target.value as typeof side);setGroup('')}}>
          {sides.map(value=><option key={value} value={value}>{value==='both'?'Bilateral':value==='left'?'Left':'Right'}</option>)}
        </select></label>}
        {choices.length > 0 && <label>Comparable setup<select value={selected?.key} onChange={event=>setGroup(event.target.value)}>
          {choices.map(item=><option key={item.key} value={item.key}>{item.label} ({item.points.length} {item.points.length===1?'day':'days'})</option>)}
        </select></label>}
      </div>
      {selected && record ? <>
        <p><strong>{selected.verified ? 'Personal record in this range:' : 'Best logged value, setup unverified:'}</strong> {record.value} {metricUnit(selected.metric)} on {dayLabel(record.day,true)}.</p>
        <Trend key={selected.key} series={selected}/>
      </> : <p>No comparable per-set records in this range. Older summaries appear below when available.</p>}
      {(actual.length > 0 || legacy.length > 0) && <h3>Exercise log</h3>}
      <ul className="training-entry-list">
        {actual.slice(0,shown).map((item,index)=><li key={item.log.id+':'+index}><details>
          <summary>{dayLabel(item.day,true)} · {item.sets.length} completed {item.sets.length===1?'set':'sets'}</summary>
          <p>Prescribed: {item.result.original.name} · {item.result.original.prescription}</p>
          {item.result.original.id!==item.result.exercise.id && <p>Substituted with {item.result.exercise.name}</p>}
          <ul>{item.result.sets.map(set=><li key={set.slot}>Set {set.slot} · {set.status==='completed'?describeSet(set,item.result.target):set.status}</li>)}</ul>
        </details></li>)}
      </ul>
      {shown<actual.length && <button className="secondary-button" onClick={()=>setShown(value=>value+8)}>Show more exercise sessions</button>}
      {legacy.length>0 && <details><summary>Older exercise summaries ({legacy.length})</summary><ul>
        {legacy.slice(0,shown).map(log=>{
          const entry=log.performance?.find(item=>item.exerciseId===id)
          return <li key={log.id}>{dayLabel(localDateKey(new Date(log.completedAt)),true)} · {entry
            ? `${entry.sets ?? '—'} sets · ${entry.amount ?? '—'} ${entry.unit}${entry.weight!==undefined ? ` · ${entry.weight} ${entry.weightUnit} (load basis unrecorded)` : ''}`
            : 'Exercise listed · no set values recorded'}</li>
        })}
      </ul>{shown<legacy.length && <button className="secondary-button" onClick={()=>setShown(value=>value+8)}>Show more older records</button>}</details>}
    </>}
  </section>
}

function ProgressionHistory({programs, range, today}: {programs:TrainingProgram[];range:DateRange;today:string}) {
  const revisions = [...programs].filter(item=>item.status!=='draft' && item.revision &&
    (inRange(item.revision.effectiveOn,range) || (item.status==='active' && item.revision.effectiveOn>today)))
    .sort((a,b)=>b.revision!.effectiveOn.localeCompare(a.revision!.effectiveOn) || b.version-a.version)
  return <section className="settings-section">
    <h2>Progression history</h2>
    {!revisions.length && <p>No approved changes in this range.</p>}
    <ul className="training-entry-list">{revisions.map(program=>{
      const revision=program.revision!
      const parent = programs.find(item=>item.id===revision.parentId)
      const date = new Date(revision.effectiveOn+'T12:00:00')
      const prior = parent ? programWeekPlans(parent,date) : []
      const later = programWeekPlans(program,date)
      const lines = revision.explanations?.length ? revision.explanations.map(item=>`${item.name} · ${item.change}. ${item.reason}`)
        : revision.kind==='undo' ? ['Restored the previous prescription.']
        : later.flatMap(session=>session.exercises.flatMap((exercise,index)=>{
          const before = prior[session.day]?.exercises[index]
          if (!before) return []
          const load=formatLoad(exercise)
          const previousLoad=formatLoad(before)
          if (JSON.stringify([exercise.id,exercise.prescription,load,exercise.progressionTarget?.technique]) ===
            JSON.stringify([before.id,before.prescription,previousLoad,before.progressionTarget?.technique])) return []
          return [`${weekdays[session.day]} · ${before.name}, ${before.prescription}${previousLoad} → ${exercise.name}, ${exercise.prescription}${load}${exercise.progressionTarget?.technique ? ' · ' + exercise.progressionTarget.technique : ''}`]
        }))
      const superseded = program.status === 'archived' && programs.some(other =>
        other.revision?.parentId === program.id && other.revision.effectiveOn <= revision.effectiveOn)
      return <li key={program.id}><details><summary>{dayLabel(revision.effectiveOn,true)} · Version {program.version}
        {superseded ? ' · Superseded before taking effect' : revision.effectiveOn > today ? ' · Scheduled' : ' · Effective'}</summary>
        {lines.length ? <ul>{lines.map((line,index)=><li key={index}>{line}</li>)}</ul> : <p>No exercise-level change was captured for this version.</p>}
        <p>{revision.evidenceIds.length ? `Based on ${revision.evidenceIds.length} saved workout records.` : 'No workout evidence linked.'}</p>
        {!revision.explanations?.length && revision.kind!=='undo' && <p>The older revision retains the prescription change. Its written explanation was not saved.</p>}
      </details></li>
    })}</ul>
  </section>
}
const weekdays = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat']
function formatLoad(exercise: ReturnType<typeof programWeekPlans>[number]['exercises'][number]) {
  const load=exercise.progressionTarget?.load
  return load ? ` · ${load.value} ${load.unit} per implement` : exercise.progressionTarget?.band ? ` · Band: ${exercise.progressionTarget.band}` : ''
}

export interface ReportingData {
  logs:WorkoutLog[]; mobility:MobilityLog[]; programs:TrainingProgram[]; now:Date
  period:ReportPeriod; onPeriod:(period:ReportPeriod)=>void; ready:boolean
}
export function useTrainingReport(data:ReportingData,member:FamilyMember['id']) {
  const today=localDateKey(data.now)
  const range=useMemo(()=>reportRange(data.period,today),[data.period,today])
  const {logs,mobility,programs,now,ready}=data
  const metrics=useMemo(()=>range && ready ? trainingMetrics(logs,mobility,programs,member,range,now) : undefined,
    [logs,mobility,programs,member,range,now,ready])
  return {today,range,metrics}
}
export function TrainingProgress({data,member,avatarId,player,onAchievements,children}: {
  data:ReportingData; member:FamilyMember;avatarId?:AvatarId|null;player:ReturnType<typeof gameProgress>
  onAchievements:()=>void;children?:React.ReactNode
}) {
  const {today,range,metrics}=useTrainingReport(data,member.id)
  const [shown,setShown] = useState(12)
  const [patternShown,setPatternShown] = useState(10)
  return <div className="training-progress">
    <header className="welcome-row"><div><h1>Training progress<span>.</span></h1><p className="lead">Your logged performance, consistency and program changes.</p></div>
      <TrainingRangeControl period={data.period} today={today} onChange={value=>{data.onPeriod(value);setShown(12);setPatternShown(10)}}/></header>
    {!range ? <p role="status">Choose an ordered date range ending today or earlier, up to 366 days.</p>
      : !metrics ? <p role="status">Waiting for your workout, mobility and program history.</p>
      : <>
        <TrainingSummary metrics={metrics} range={range}/>
        <ExerciseHistory metrics={metrics}/>
        <section className="settings-section">
          <h2>Weekly training volume and frequency</h2>
          <p>Compare recorded sets, reps and sessions by week.</p>
          <details className="training-explainer">
            <summary>How to read this</summary>
            <ul>
              <li><strong>Strength volume.</strong> Completed strength sets count once, with recorded reps from both sides for unilateral movements. Time and distance are excluded from reps.</li>
              <li><strong>Sessions.</strong> Counts logged strength, mobility and conditioning sessions. Older logs with a known workout type still count as sessions. A zero in the volume columns means no qualifying sets or reps were recorded.</li>
              <li><strong>Schedule.</strong> Due counts scheduled workouts other than upcoming sessions. Completed counts verified full completions.</li>
              <li><strong>Partial weeks.</strong> Totals include only dates in the selected range.</li>
            </ul>
          </details>
          <p className="training-table-hint" id="weekly-scroll-hint">Swipe within the table, or focus it and use the arrow keys, to see more columns.</p>
          <div className="training-table-wrap" tabIndex={0} role="region" aria-label="Weekly training table" aria-describedby="weekly-scroll-hint"
            onKeyDown={event => {
              const table = event.currentTarget
              if (table.scrollWidth <= table.clientWidth || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return
              event.preventDefault()
              table.scrollBy({ left: (event.key === 'ArrowLeft' ? -1 : 1) * table.clientWidth / 2 })
            }}>
            <table className="training-weekly-table">
              <colgroup span={1}/><colgroup span={2}/><colgroup span={3}/><colgroup span={2}/>
              <thead>
                <tr><th scope="col" rowSpan={2}>Week of</th><th scope="colgroup" colSpan={2}>Strength volume</th><th scope="colgroup" colSpan={3}>Sessions</th><th scope="colgroup" colSpan={2}>Schedule</th></tr>
                <tr><th scope="col">Sets</th><th scope="col">Reps</th><th scope="col">Strength</th><th scope="col">Mobility</th><th scope="col">Conditioning</th><th scope="col">Due</th><th scope="col">Completed</th></tr>
              </thead>
              <tbody>{metrics.weeks.map(week=><tr key={week.day}><th scope="row">{dayLabel(week.day)}</th><td>{week.sets}</td><td>{week.reps}</td><td>{week.strength}</td><td>{week.mobility}</td><td>{week.cardio}</td><td>{week.planned}</td><td>{week.completed}</td></tr>)}</tbody>
            </table>
          </div>
        </section>
        <section className="settings-section">
          <h2>Movement pattern coverage</h2>
          <p>Completed sets by primary pattern. A set belongs to one pattern.</p>
          {Object.keys(metrics.patterns).length===0 ? <p>No recorded sets in this range.</p> : <>
            <ul className="training-entry-list">{Object.entries(metrics.patterns).sort(([a],[b])=>a.localeCompare(b)).slice(0,patternShown)
              .map(([pattern,count])=><li key={pattern}>{pattern.replace(/-/g,' ')} · {count} {count===1?'set':'sets'}</li>)}</ul>
            {patternShown<Object.keys(metrics.patterns).length && <button className="secondary-button" onClick={()=>setPatternShown(value=>value+10)}>Show more patterns</button>}
          </>}
        </section>
        <section className="settings-section">
          <h2>Planned versus completed workouts</h2>
          <p>See which scheduled workouts you finished and what’s next.</p>
          <details className="training-explainer">
            <summary>How workouts are matched</summary>
            <p>Records are matched to the scheduled workout and saved program version. A partial session has missing prescribed sets. Today’s unfinished session is upcoming. Earlier schedules may be unavailable if activation was never recorded.</p>
          </details>
          {metrics.planned.length ? <ul className="training-entry-list">{[...metrics.planned].reverse().slice(0,shown).map(slot=>
            <li key={slot.id}><strong>{dayLabel(slot.day,true)} · {slot.title}</strong><span>{slot.status}</span></li>)}</ul>
            : <p>No verifiable planned workouts in this range. Logged sessions still appear in the training summary.</p>}
          {shown<metrics.planned.length && <button className="secondary-button" onClick={()=>setShown(value=>value+12)}>Show more scheduled workouts</button>}
        </section>
        <ProgressionHistory programs={data.programs} range={range} today={today}/>
      </>}
    {children}
    <section aria-label="Game progress">
      <h2>Game progress</h2><p>Lifetime XP, streaks and achievements.</p>
      <PlayerPanel avatarId={avatarId} progress={player}
        weeklyCount={data.logs.filter(log=>log.completedAt && localDateKey(new Date(log.completedAt))>=localDateKey(weekStart(data.now)) && Date.parse(log.completedAt)<=+data.now).length}
        weeklyGoal={member.weeklyGoal} onAchievements={onAchievements}/>
    </section>
  </div>
}
