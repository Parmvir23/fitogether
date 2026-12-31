import { useEffect, useRef, useState } from 'react'
import { playWorkoutCue, prepareWorkoutCues } from './workoutCues'

export function TimedSetControl({ seconds, label, onRecord }: {
  seconds: number
  label: string
  onRecord: (actual: number) => void
}) {
  const [elapsed, setElapsed] = useState(0)
  const [started, setStarted] = useState<number | null>(null)
  const [now, setNow] = useState(Date.now)
  const [stopped, setStopped] = useState(false)
  const record = useRef(onRecord)
  useEffect(() => { record.current = onRecord }, [onRecord])
  const budget = seconds * 1000
  const measured = Math.min(budget, elapsed + (started === null ? 0 : Math.max(0, now - started)))
  const complete = measured === budget
  useEffect(() => {
    if (started === null) return
    const timer = window.setInterval(() => {
      const time = Date.now()
      setNow(time)
      if (elapsed + time - started >= budget) {
        window.clearInterval(timer)
        setElapsed(budget)
        setStarted(null)
        setStopped(true)
        record.current(seconds)
        playWorkoutCue('timer')
      }
    }, 100)
    return () => window.clearInterval(timer)
  }, [budget, elapsed, seconds, started])

  function toggle() {
    const time = Date.now()
    setNow(time)
    if (started !== null) {
      setElapsed(Math.min(budget, elapsed + Math.max(0, time - started)))
      setStarted(null)
    } else {
      prepareWorkoutCues()
      setStarted(time)
    }
  }

  function stop() {
    const duration = Math.min(budget, elapsed + (started === null ? 0 : Math.max(0, Date.now() - started)))
    setElapsed(duration)
    setStarted(null)
    setStopped(true)
    const actual = Math.floor(duration / 1000)
    if (actual > 0) onRecord(actual)
  }

  const remaining = Math.ceil((budget - measured) / 1000)
  return <div className="set-toolbar" aria-label={label}>
    <span role="timer" aria-label={`${label} remaining`}>{label} {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}</span>
    {!stopped && <button className="secondary-button" type="button" onClick={toggle}>{started !== null ? 'Pause' : elapsed ? 'Resume' : 'Start'} timer</button>}
    {!stopped && (started !== null || elapsed > 0) && <button className="subtle-link" type="button" onClick={stop}>Stop timer</button>}
    {(elapsed > 0 || started !== null || stopped) && <button className="subtle-link" type="button" onClick={() => {
      setStarted(null); setElapsed(0); setStopped(false)
    }}>Reset timer</button>}
    {complete && <span role="status">Time is up. Review and complete the set.</span>}
  </div>
}
