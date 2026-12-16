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
  const [familyName, setFamilyName] = useState('Our family')
  const [inviteCode, setInviteCode] = useState('')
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
  if (checking) return <main className="auth-shell"><section className="auth-card"><span className="brand-mark"><span>F</span></span><p>Checking your family space…</p></section></main>
  if (session && identity) return <App cloudIdentity={identity} />

  const submitAuth = async (event: React.FormEvent<HTMLFormElement>) => {
    const client = supabase
    if (!client) return
    event.preventDefault(); setBusy(true); setMessage('')
    const result = mode === 'sign-up'
      ? await client.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin } })
      : await client.auth.signInWithPassword({ email, password })
    setBusy(false)
    if (result.error) setMessage(result.error.message)
    else if (mode === 'sign-up' && !result.data.session) setMessage('Check your email to confirm your account, then sign in here.')
    else if (mode === 'sign-up') setName(email.split('@')[0] ?? '')
  }

  const createFamily = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); const client = supabase; if (!client) return; setBusy(true); setMessage('')
    const { data, error } = await client.rpc('create_family', { family_name: familyName, owner_name: name || email.split('@')[0] || 'You' })
    setBusy(false); if (error) setMessage(error.message); else if (data) window.location.reload()
  }

  const joinFamily = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); const client = supabase; if (!client) return; setBusy(true); setMessage('')
    const { error } = await client.rpc('join_family', { invite_code: inviteCode.trim(), display_name: name || email.split('@')[0] || 'Family member' })
    setBusy(false); if (error) setMessage(error.message); else window.location.reload()
  }

  return <main className="auth-shell"><section className="auth-card"><div className="auth-brand"><span className="brand-mark">F</span><span>fitogether<span className="brand-dot">.</span></span></div>
    {session ? <>{identity ? null : <><div className="eyebrow">ONE LAST STEP</div><h1>Join your family<span>.</span></h1><p className="auth-intro">Create a new family space, or enter an invite code from a family member.</p><label>Your name<input value={name} onChange={(event) => setName(event.target.value)} placeholder="Name"/></label><form onSubmit={createFamily} className="auth-form"><label>Family name<input value={familyName} onChange={(event) => setFamilyName(event.target.value)} required maxLength={80}/></label><button className="primary-button" disabled={busy}>Create family space</button></form><div className="auth-or"><span>OR JOIN AN EXISTING FAMILY</span></div><form onSubmit={joinFamily} className="auth-form"><label>Invite code<input value={inviteCode} onChange={(event) => setInviteCode(event.target.value)} placeholder="Paste invite code" required/></label><button className="secondary-button" disabled={busy}>Join family</button></form></>}</> : <><div className="eyebrow">YOUR FAMILY, IN MOTION</div><h1>{mode === 'sign-in' ? 'Welcome back.' : 'Create your account.'}</h1><p className="auth-intro">Sign in to see your family’s shared plans and progress.</p><form onSubmit={submitAuth} className="auth-form"><label>Email<input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required/></label><label>Password<input type="password" autoComplete={mode === 'sign-in' ? 'current-password' : 'new-password'} minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} required/></label><button className="primary-button" disabled={busy}>{busy ? 'Please wait…' : mode === 'sign-in' ? 'Sign in' : 'Create account'}</button></form><button className="auth-switch" onClick={() => { setMode(mode === 'sign-in' ? 'sign-up' : 'sign-in'); setMessage('') }}>{mode === 'sign-in' ? 'New to Fitogether? Create an account' : 'Already have an account? Sign in'}</button></>}
    {message && <div className="auth-message" role="status">{message}</div>}
    {session && <button className="auth-switch" onClick={() => void supabase?.auth.signOut()}>Sign out</button>}
  </section></main>
}
