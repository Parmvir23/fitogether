import { useEffect, useRef, useState } from 'react'
import type { Exercise } from './domain'
import type { ExercisePlayer, Sex } from './third-party/talktofit/player'
import catalog from './demoCatalog.json'
import './ExerciseDemo.css'

type Clip = (typeof catalog.clips)[keyof typeof catalog.clips]
export function ExerciseDemo({ exercise }: { exercise: Pick<Exercise, 'name' | 'cue' | 'demonstration'> }) {
  const [open, setOpen] = useState(false)
  const [model, setModel] = useState<Sex>('female')
  const [attempt, setAttempt] = useState(0)
  const clip = exercise.demonstration && catalog.clips[exercise.demonstration.id]
  if (!clip) return null
  return <section className="exercise-demo" aria-label={exercise.name + ' demonstration'}>
    <button type="button" className="secondary-button" aria-expanded={open} onClick={() => setOpen(!open)}>
      {open ? 'Close 3D demo' : 'View 3D demo'}
    </button>
    {open && <>
      <label>Model <select value={model} onChange={e => setModel(e.target.value as Sex)}>
        <option value="female">Female</option><option value="male">Male</option>
      </select></label>
      <Viewer key={clip.id + model + attempt} clip={clip} sex={model} cue={exercise.cue} onRetry={() => setAttempt(current => current + 1)}/>
    </>}
  </section>
}

function Viewer({ clip, sex, cue, onRetry }: { clip: Clip; sex: Sex; cue: string; onRetry: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const player = useRef<ExercisePlayer | null>(null)
  const slider = useRef<HTMLInputElement>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [playing, setPlaying] = useState(false)
  const [form, setForm] = useState('')
  useEffect(() => {
    const element = canvas.current!
    let active = true
    const timeout = window.setTimeout(fail, 12000)
    function release() {
      active = false
      window.clearTimeout(timeout)
      element.removeEventListener('webglcontextlost', fail)
      player.current?.dispose()
      player.current = null
    }
    function fail() {
      if (active) setStatus('failed')
      release()
    }
    element.addEventListener('webglcontextlost', fail)
    import('./third-party/talktofit/player').then(async ({ ExercisePlayer }) => {
      if (!active) return
      const instance = new ExercisePlayer(element, {
        data: import.meta.env.BASE_URL + 'demos/' + catalog.revision,
        accent: 0xcf6340,
        onFrame(frame) { if (slider.current) slider.current.value = String(frame) },
      })
      player.current = instance
      const loaded = await instance.load(clip.id, sex, clip.muscles.map(m => m.share))
      if (!active) return
      if (!loaded) { fail(); return }
      window.clearTimeout(timeout)
      setStatus('ready')
    }).catch(fail)
    return release
  }, [clip, sex])

  const mistake = clip.mistakes.find(m => m.id === form)
  return <>
    {status === 'failed' ? <div className="exercise-demo-fallback">
      <p role="alert">The 3D demo couldn’t load. Use the illustrations and steps in this guide. {cue}</p>
      <button type="button" className="secondary-button" onClick={onRetry}>Retry 3D demo</button>
    </div> :
      <canvas ref={canvas} aria-label={clip.name + ' in 3D'} role="img">{cue}</canvas>}
    {status === 'loading' && <span role="status">Loading movement…</span>}
    {status === 'ready' && <>
      <input ref={slider} type="range" aria-label="Movement frame" min="0" max={clip.frames - 1} defaultValue="0"
        onChange={e => { player.current?.pause(); setPlaying(false); player.current?.seek(e.target.valueAsNumber) }}/>
      <button type="button" className="primary-button" onClick={() => {
        if (playing) player.current?.pause()
        else player.current?.play()
        setPlaying(!playing)
      }}>{playing ? 'Pause' : 'Play'}</button>
      <label>Speed <select defaultValue="1" onChange={e => { if (player.current) player.current.speed = Number(e.target.value) }}>
        {[0.25, 0.5, 0.75, 1, 1.25].map(n => <option key={n} value={n}>{n}×</option>)}
      </select></label>
      {['Left','Right'].map((side, i) => <button type="button" key={side} className="secondary-button"
        onClick={() => player.current?.rotate((i ? 1 : -1) * Math.PI / 6)}>Rotate {side.toLowerCase()}</button>)}
      <label>Muscles <select disabled={!!mistake} onChange={e => player.current?.select(Number(e.target.value))}>
        <option value="0">All working muscles</option>
        {clip.muscles.map((m, i) => <option key={m.name} value={i+1}>{m.name}</option>)}
      </select></label>
      <label>Form <select value={form} onChange={e => {
        setForm(e.target.value)
        player.current?.compare(clip.mistakes.find(m => m.id === e.target.value) ?? null)
      }}>
        <option value="">Correct form</option>
        {clip.mistakes.map(m => <option key={m.id} value={m.id}>Mistake — {m.label}</option>)}
      </select></label>
      {mistake && <strong role="status">Avoid this form — {mistake.label}</strong>}
    </>}
  </>
}
