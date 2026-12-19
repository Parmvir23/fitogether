import { useEffect, useState } from 'react'
import { exerciseLibrary, movementPatterns } from './training'
import { supabase } from './lib/supabase'

type Suggestion = { id: string; name: string; description: string | null; demo_url: string | null; category: string; reason: string; status: string; review_note: string | null }
const localKey = 'fitogether-local-suggestions-v1'
function localSuggestions(): Suggestion[] {
  try { const v: unknown = JSON.parse(localStorage.getItem(localKey) ?? '[]'); return Array.isArray(v) ? v : [] } catch { return [] }
}
const reviewChecks = ['Checked names and aliases','Assessed benefit and relevance','Verified technique and safety','Recorded difficulty and equipment','Identified related variations']
const normalized = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
function matchingExercises(name: string) {
  const query = normalized(name)
  if (query.length < 3) return []
  return exerciseLibrary.filter(e => [e.name, ...(e.details?.aliases ?? [])].some(n => normalized(n) === query))
}
export function SuggestionsPanel({ cloud }: { cloud: boolean }) {
  const [items, setItems] = useState<Suggestion[]>([])
  const [reviewer, setReviewer] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [url, setUrl] = useState('')
  const [category, setCategory] = useState<string>('functional')
  const [reason, setReason] = useState('')
  const [message, setMessage] = useState('')
  const [note, setNote] = useState('')
  const [checks, setChecks] = useState<Record<string, string[]>>({})
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let active = true
    if (!cloud || !supabase) { setItems(localSuggestions()); return }
    void Promise.all([supabase.from('exercise_suggestions').select('id,name,description,demo_url,category,reason,status,review_note').order('created_at', { ascending: false }), supabase.rpc('is_exercise_reviewer')]).then(([rows, role]) => {
      if (!active) return
      if (rows.error || role.error) setMessage('Could not load suggestions. Check the database migration.')
      else { setItems(rows.data as Suggestion[]); setReviewer(role.data === true) }
    })
    return () => { active = false }
  }, [cloud])
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setMessage('')
    if (url && !/^https:\/\//i.test(url.trim())) { setMessage('Use a secure HTTPS demonstration link.'); return }
    setBusy(true)
    try {
      const entry = { name: name.trim(), description: description.trim() || null, demo_url: url.trim() || null, category, reason: reason.trim() }
      let record: Suggestion
      if (cloud && supabase) {
        const { data: { user }, error: authError } = await supabase.auth.getUser()
        if (authError || !user) throw new Error('Sign in to submit a suggestion.')
        const { data, error } = await supabase.from('exercise_suggestions').insert({ ...entry, submitted_by: user.id }).select('id,name,description,demo_url,category,reason,status,review_note').single()
        if (error) throw error
        record = data as Suggestion
      } else {
        record = { ...entry, id: crypto.randomUUID(), status: 'pending', review_note: null }
        localStorage.setItem(localKey, JSON.stringify([record, ...items]))
      }
      setItems(current => [record, ...current]); setName(''); setDescription(''); setUrl(''); setReason(''); setMessage('Suggestion submitted for review.')
    } catch (err) { setMessage(err instanceof Error ? err.message : 'Could not submit suggestion.') }
    finally { setBusy(false) }
  }
  const review = async (id: string, status: string) => {
    if (!reviewer || !supabase || note.trim().length < 2) { setMessage('Enter a review note first.'); return }
    const item = items.find(i => i.id === id)
    if (status === 'approved' && (!item || matchingExercises(item.name).length || (checks[id]?.length ?? 0) !== reviewChecks.length)) {
      setMessage('Check every review item and resolve any existing match before approving.'); return
    }
    setBusy(true)
    const { error } = await supabase.rpc('review_exercise_suggestion', { suggestion_id: id, new_status: status, note: note.trim(), checks: checks[id] ?? [] })
    if (error) setMessage(error.message)
    else { setItems(current => current.map(i => i.id === id ? { ...i, status, review_note: note.trim() } : i)); setNote(''); setMessage('Review saved. Approved items still need a curated library record.') }
    setBusy(false)
  }
  return <section className="settings-section suggestion-panel">
    <h2>Suggest an exercise</h2><p>Suggestions are reviewed before they can enter the workout library.</p>
    <form onSubmit={e => void submit(e)} className="action-fields">
      <label>Exercise name<input required minLength={2} maxLength={120} value={name} onChange={e => setName(e.target.value)}/></label>
      {!!matchingExercises(name).length && <p>Already in the library: {matchingExercises(name).map(e => e.name).join(', ')}.</p>}
      <label>Description (optional)<textarea maxLength={2000} value={description} onChange={e => setDescription(e.target.value)}/></label>
      <label>Demonstration link (optional)<input type="url" placeholder="https://" maxLength={1000} value={url} onChange={e => setUrl(e.target.value)}/></label>
      <label>Category<select value={category} onChange={e => setCategory(e.target.value)}>{movementPatterns.map(p => <option key={p} value={p}>{p.replace(/-/g, ' ')}</option>)}</select></label>
      <label>Why add it?<textarea required minLength={2} maxLength={1000} value={reason} onChange={e => setReason(e.target.value)}/></label>
      <button className="primary-button" disabled={busy}>Submit suggestion</button>
    </form>
    {message && <p role="status">{message}</p>}
    {items.map(i => <article className="suggestion-item" key={i.id}><strong>{i.name}</strong> · {i.status}<p>{i.reason}</p>
      {i.demo_url && /^https:\/\//i.test(i.demo_url) && <a href={i.demo_url} target="_blank" rel="noreferrer">View demonstration</a>}
      {i.review_note && <p>Review: {i.review_note}</p>}
      {reviewer && i.status === 'pending' && <div className="action-fields"><p>Check aliases, benefit, technique, safety, equipment and progression before deciding.</p>
        {!!matchingExercises(i.name).length && <p>Existing match: {matchingExercises(i.name).map(e => e.name).join(', ')}. Mark as duplicate.</p>}
        {reviewChecks.map(check => <label key={check}><input type="checkbox" checked={checks[i.id]?.includes(check) ?? false} onChange={e => setChecks(current => ({
          ...current, [i.id]: e.target.checked ? [...(current[i.id] ?? []), check] : (current[i.id] ?? []).filter(c => c !== check)
        }))}/> {check}</label>)}
        <label>Review note<input value={note} maxLength={2000} onChange={e => setNote(e.target.value)}/></label>
        {['approved','rejected','duplicate'].map(s => <button key={s} disabled={busy} className="secondary-button" onClick={() => void review(i.id, s)}>{s}</button>)}</div>}
    </article>)}
  </section>
}
