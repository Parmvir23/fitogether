import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './lib/supabase'
import App from './App'

interface CloudIdentity { familyId: string; memberKey: string }

export default function AuthGate() {
  const [session, setSession] = useState<Session | null>(null)
  const [identity, setIdentity] = useState<CloudIdentity | null>(null)
  const [checking, setChecking] = useState(true)
  const [mode, setMode] = useState<'sign-in' | 'sign-up'>('sign-in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const client = supabase
    if (!client) { setChecking(false); return }
    let alive = true
    const load = async (next: Session | null) => {
      if (!alive) return
      setSession(next)
      if (!next) { setIdentity(null); setChecking(false); return }
      setChecking(true)
      const { data, error } = await client.from('family_members').select('family_id, member_key').eq('account_id', next.user.id).maybeSingle()
      if (!alive) return
      setIdentity(error || !data ? null : { familyId: data.family_id, memberKey: data.member_key })
      setChecking(false)
    }
    void client.auth.getSession().then(({ data }) => load(data.session))
    const { data: { subscription } } = client.auth.onAuthStateChange((_event, next) => { void load(next) })
    return () => { alive = false; subscription.unsubscribe() }
  }, [])

  if (!supabase) return <App />
  if (checking) return <main className="auth-shell"><section className="auth-card"><span className="brand-mark"><span>F</span></span><p>Checking your player profile…</p></section></main>
  if (session && identity) return <App cloudIdentity={identity} />

  const submitAuth = async (event: React.FormEvent<HTMLFormElement>) => {
    const client = supabase
    if (!client) return
    event.preventDefault(); setBusy(true); setMessage('')
    const result = mode === 'sign-up'
      ? await client.auth.signUp({ email, password, options: { emailRedirectTo: new URL(import.meta.env.BASE_URL, window.location.origin).href } })
      : await client.auth.signInWithPassword({ email, password })
    setBusy(false)
    if (result.error) setMessage(result.error.message)
    else if (mode === 'sign-up' && !result.data.session) setMessage('Check your email to confirm your account, then sign in here.')
    else if (mode === 'sign-up') setName(email.split('@')[0] ?? '')
  }

  const createProfile = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); const client = supabase; if (!client) return
    setBusy(true); setMessage('')
    const { error } = await client.rpc('create_individual_profile', { display_name: name.trim() })
    setBusy(false); if (error) setMessage(error.message); else window.location.reload()
  }

  return <main className="auth-shell"><section className="auth-card"><div className="auth-brand"><span className="brand-mark">F</span><span>fitogether<span className="brand-dot">.</span></span></div>
    {session ? <><div className="eyebrow">ONE LAST STEP</div><h1>Create your profile<span>.</span></h1>
      <p className="auth-intro">Choose your player name. You can connect with friends in Reports after setup.</p>
      <form onSubmit={createProfile} className="auth-form"><label>Player name<input value={name} onChange={event => setName(event.target.value)} placeholder="Your name" maxLength={80} required/></label>
        <button className="primary-button" disabled={busy || !name.trim()}>Create profile</button></form></>
    : <><div className="eyebrow">YOUR TRAINING JOURNEY</div><h1>{mode === 'sign-in' ? 'Welcome back.' : 'Create your account.'}</h1>
      <p className="auth-intro">Sign in to your personal training profile.</p><form onSubmit={submitAuth} className="auth-form">
        <label>Email<input type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} required/></label>
        <label>Password<input type="password" autoComplete={mode === 'sign-in' ? 'current-password' : 'new-password'} minLength={8} value={password} onChange={event => setPassword(event.target.value)} required/></label>
        <button className="primary-button" disabled={busy}>{busy ? 'Please wait…' : mode === 'sign-in' ? 'Sign in' : 'Create account'}</button></form>
      <button className="auth-switch" onClick={() => { setMode(mode === 'sign-in' ? 'sign-up' : 'sign-in'); setMessage('') }}>{mode === 'sign-in' ? 'New to Fitogether? Create an account' : 'Already have an account? Sign in'}</button></>}
    {message && <div className="auth-message" role="status">{message}</div>}
    {session && <button className="auth-switch" onClick={() => void supabase?.auth.signOut()}>Sign out</button>}
  </section></main>
}
