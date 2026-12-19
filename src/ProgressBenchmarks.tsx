import { useEffect, useState } from 'react'
import { supabase } from './lib/supabase'
import { localDay, type MobilityLog } from './mobility'

type Kind = 'single-leg-balance' | 'ankle-knee-to-wall' | 'chair-stands'
type Side = 'left' | 'right' | 'both'
interface Benchmark { id: string; kind: Kind; value: number; side: Side; supported: boolean; day: string }
const labels: Record<Kind, string> = {
  'single-leg-balance': 'Single-leg balance (seconds)',
  'ankle-knee-to-wall': 'Ankle knee-to-wall (cm)',
  'chair-stands': 'Chair stands (reps)',
}
export function ProgressBenchmarks({ cloud, member, mobility }: { cloud: boolean; member: string; mobility: MobilityLog[] }) {
  const key = 'fitogether-benchmarks-v1:' + member
  const [items, setItems] = useState<Benchmark[]>(() => {
    if (cloud) return []
    try { const v: unknown = JSON.parse(localStorage.getItem(key) ?? '[]'); return Array.isArray(v) ? v : [] } catch { return [] }
  })
  const [kind, setKind] = useState<Kind>('single-leg-balance')
  const [side, setSide] = useState<Side>('left')
  const [value, setValue] = useState('')
  const [supported, setSupported] = useState(true)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!cloud || !supabase) return
    let active = true
    void supabase.from('fitness_benchmarks').select('id,kind,value,side,supported,measured_at').order('measured_at', { ascending: false }).then(({ data, error }) => {
      if (!active) return
      if (error) setMessage('Could not load benchmarks.')
      else setItems((data ?? []).map(r => ({ id: r.id, kind: r.kind, value: Number(r.value), side: r.side, supported: r.supported, day: r.measured_at })))
    })
    return () => { active = false }
  }, [cloud])
  const save = async (event: React.FormEvent) => {
    event.preventDefault(); setMessage('')
    const number = Number(value)
    if (!Number.isFinite(number) || number <= 0 || number > 1000) { setMessage('Enter a positive measurement.'); return }
    setBusy(true)
    try {
      let entry: Benchmark = { id: crypto.randomUUID(), kind, value: number, side: kind === 'chair-stands' ? 'both' : side, supported, day: localDay() }
      if (cloud && supabase) {
        const { data: { user }, error: authError } = await supabase.auth.getUser()
        if (authError || !user) throw new Error('Sign in to save.')
        const { data, error } = await supabase.from('fitness_benchmarks').insert({ user_id: user.id, kind, value: number, side: entry.side, supported, measured_at: entry.day }).select('id').single()
        if (error) throw error
        entry = { ...entry, id: data.id }
      }
      const next = [entry, ...items]
      if (!cloud) localStorage.setItem(key, JSON.stringify(next))
      setItems(next); setValue(''); setMessage('Benchmark saved.')
    } catch { setMessage('Could not save benchmark.') }
    finally { setBusy(false) }
  }
  return <section className="settings-section action-fields">
    <h2>Mobility & balance progress</h2>
    <p>Morning sessions: {mobility.filter(m => m.type === 'morning').length} · Evening sessions: {mobility.filter(m => m.type === 'evening').length}</p>
    <details><summary>Record a personal benchmark</summary>
      <form className="action-fields" onSubmit={e => void save(e)}>
        <p>Use the same comfortable setup each time. Keep a stable support within reach for balance.</p>
        <label>Benchmark<select value={kind} onChange={e => setKind(e.target.value as Kind)}>{Object.entries(labels).map(([k,l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        {kind !== 'chair-stands' && <label>Side<select value={side} onChange={e => setSide(e.target.value as Side)}><option value="left">Left</option><option value="right">Right</option></select></label>}
        <label>Measurement<input required type="number" min="0.1" max="1000" step="any" value={value} onChange={e => setValue(e.target.value)}/></label>
        <label><input type="checkbox" checked={supported} onChange={e => setSupported(e.target.checked)}/> Used support</label>
        <button className="primary-button" disabled={busy}>Save benchmark</button>
      </form>
    </details>
    {items.slice(0, 10).map(i => <div className="suggestion-item" key={i.id}>{labels[i.kind]} · {i.value} · {i.side} · {i.supported ? 'Supported' : 'Unsupported'} · {i.day}</div>)}
    {message && <p role="status">{message}</p>}
  </section>
}
