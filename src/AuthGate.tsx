import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './lib/supabase'
import App, { type CloudIdentity } from './App'

type PasswordFlow = 'invite' | 'recovery'
const pendingPasswordKey = 'fitogether-pending-password'
const baseUrl = () => new URL(import.meta.env.BASE_URL, window.location.origin).href

type EmailLink = { type: PasswordFlow; tokenHash: string | null } |
  { type: PasswordFlow; accessToken: string; refreshToken: string }

function isPasswordFlow(value: string | null): value is PasswordFlow {
  return value === 'invite' || value === 'recovery'
}

function readEmailLink(): EmailLink | null {
  const hash = new URLSearchParams(window.location.hash.slice(1))
  const flow = hash.get('flow')
  if (isPasswordFlow(flow)) return { type: flow, tokenHash: hash.get('token_hash') }

  // The default Supabase templates verify the link before redirecting to the app.
  const type = hash.get('type')
  const accessToken = hash.get('access_token')
  const refreshToken = hash.get('refresh_token')
  return isPasswordFlow(type) && accessToken && refreshToken ? { type, accessToken, refreshToken } : null
}

export default function AuthGate() {
  const [session, setSession] = useState<Session | null>(null)
  const [identity, setIdentity] = useState<CloudIdentity | null>(null)
  const [identityError, setIdentityError] = useState(false)
  const [checking, setChecking] = useState(true)
  const [link, setLink] = useState(readEmailLink)
  const [passwordAccount, setPasswordAccount] = useState(() => sessionStorage.getItem(pendingPasswordKey))
  const [mode, setMode] = useState<'sign-in' | 'forgot'>('sign-in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [name, setName] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const onHashChange = () => setLink(readEmailLink())
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  useEffect(() => {
    const client = supabase
    if (!client) return
    let active = true
    let account: string | undefined
    let generation = 0
    let timer: ReturnType<typeof setTimeout>
    const { data: { subscription } } = client.auth.onAuthStateChange((event, next) => {
      if (event === 'TOKEN_REFRESHED' || (event === 'SIGNED_IN' && account === next?.user.id)) return
      account = next?.user.id
      const attempt = ++generation
      clearTimeout(timer)
      setSession(next)
      setIdentity(null)
      setIdentityError(false)
      setChecking(!!next)
      if (!next) return
      const owner = next.user.id
      timer = setTimeout(async () => {
        const { data, error } = await client.from('family_members').select('family_id, member_key, display_name').eq('account_id', owner).maybeSingle()
        if (!active || attempt !== generation) return
        setIdentity(error || !data ? null : { familyId: data.family_id, memberKey: data.member_key, accountId: owner, displayName: data.display_name?.trim() || 'You' })
        setIdentityError(!!error)
        setChecking(false)
      }, 0)
    })
    return () => { active = false; clearTimeout(timer); subscription.unsubscribe() }
  }, [])

  const client = supabase
  if (!client && import.meta.env.DEV && import.meta.env.VITE_FITOGETHER_LOCAL_PREVIEW === 'true') return <App />
  const needsPassword = !!session && passwordAccount === session.user.id

  const beginPasswordSetup = async (emailLink: EmailLink) => {
    if (!client) return
    setBusy(true)
    setMessage('')
    history.replaceState(history.state, '', window.location.pathname + window.location.search)
    try {
      const result = 'tokenHash' in emailLink
        ? emailLink.tokenHash && await client.auth.verifyOtp({ type: emailLink.type, token_hash: emailLink.tokenHash })
        : await client.auth.setSession({ access_token: emailLink.accessToken, refresh_token: emailLink.refreshToken })
      if (!result) throw new Error()
      const { data, error } = result
      if (error || !data.session) throw new Error()
      sessionStorage.setItem(pendingPasswordKey, data.session.user.id)
      setPasswordAccount(data.session.user.id)
      setPassword('')
      setConfirmation('')
    } catch {
      setMessage('This link is invalid or expired. Request a new password link or ask the person who invited you.')
    } finally {
      setLink(null)
      setBusy(false)
    }
  }

  const submitAuth = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!client) return
    setBusy(true)
    setMessage('')
    try {
      if (mode === 'forgot') {
        await client.auth.resetPasswordForEmail(email.trim(), { redirectTo: baseUrl() })
      } else {
        const { error } = await client.auth.signInWithPassword({ email: email.trim(), password })
        if (error) throw new Error()
        setPassword('')
      }
    } catch {
      if (mode === 'sign-in') setMessage('Could not sign in. Check your email and password and try again.')
    } finally {
      if (mode === 'forgot') setMessage('If an account exists for this address, check your inbox for a password reset link.')
      setBusy(false)
    }
  }

  const savePassword = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!client || !needsPassword) return
    if (password.length < 12 || password !== confirmation) {
      setMessage('Use at least 12 characters and enter the same password twice.')
      return
    }
    setBusy(true)
    setMessage('')
    try {
      const { error } = await client.auth.updateUser({ password })
      if (error) throw new Error()
      sessionStorage.removeItem(pendingPasswordKey)
      setPasswordAccount(null)
      setPassword('')
      setConfirmation('')
    } catch {
      setMessage('Could not save the password. Choose a different password or request a new link.')
    } finally { setBusy(false) }
  }

  const createProfile = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!client) return
    setBusy(true)
    setMessage('')
    try {
      const { error } = await client.rpc('create_individual_profile', { display_name: name.trim() })
      if (error) throw new Error()
      window.location.reload()
    } catch {
      setMessage('Could not create your profile. Verify that you used your invitation link to set a password.')
      setBusy(false)
    }
  }

  if (!link && !needsPassword && !checking && session && identity) {
    return <App key={identity.accountId + identity.familyId + identity.memberKey} cloudIdentity={identity} />
  }

  return <main className="auth-shell"><section className="auth-card"><div className="auth-brand"><span className="brand-mark">F</span><span>fitogether<span className="brand-dot">.</span></span></div>
    {!client ? <><h1>Sign-in unavailable.</h1><p className="auth-intro">Fitogether could not connect to its account service. Try again later.</p></>
    : link ? <><h1>{link.type === 'invite' ? 'Accept your invitation.' : 'Reset your password.'}</h1>
      <p className="auth-intro">Continue to choose a password for the account that received this email.</p>
      <button className="primary-button" disabled={busy} onClick={() => void beginPasswordSetup(link)}>{busy ? 'Verifying…' : 'Continue'}</button></>
    : needsPassword ? <><h1>Choose a password.</h1><p className="auth-intro">Use at least 12 characters.</p>
      <form className="auth-form" onSubmit={savePassword}>
        <label>New password<input type="password" autoComplete="new-password" minLength={12} value={password} onChange={event => setPassword(event.target.value)} required/></label>
        <label>Confirm password<input type="password" autoComplete="new-password" minLength={12} value={confirmation} onChange={event => setConfirmation(event.target.value)} required/></label>
        <button className="primary-button" disabled={busy}>Save password</button>
      </form></>
    : checking ? <p>Checking your player profile…</p>
    : session && identityError ? <><h1>Could not load your profile</h1><button className="primary-button" onClick={() => window.location.reload()}>Retry</button></>
    : session ? <><div className="eyebrow">ONE LAST STEP</div><h1>Create your profile<span>.</span></h1>
      <p className="auth-intro">Choose your player name. You can connect with friends in Reports after setup.</p>
      <form onSubmit={createProfile} className="auth-form"><label>Player name<input value={name} onChange={event => setName(event.target.value)} placeholder="Your name" maxLength={80} required/></label>
        <button className="primary-button" disabled={busy || !name.trim()}>Create profile</button></form></>
    : <><div className="eyebrow">YOUR TRAINING JOURNEY</div><h1>{mode === 'sign-in' ? 'Welcome back.' : 'Forgot your password?'}</h1>
      <p className="auth-intro">{mode === 'sign-in' ? 'Sign in to your training profile. New accounts are by invitation.' : 'Enter the email address for your Fitogether account.'}</p>
      <form onSubmit={submitAuth} className="auth-form">
        <label>Email<input type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} required/></label>
        {mode === 'sign-in' && <label>Password<input type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} required/></label>}
        <button className="primary-button" disabled={busy}>{busy ? 'Please wait…' : mode === 'sign-in' ? 'Sign in' : 'Send reset link'}</button>
      </form>
      <button className="auth-switch" disabled={busy} onClick={() => { setMode(mode === 'sign-in' ? 'forgot' : 'sign-in'); setMessage(''); setPassword('') }}>{mode === 'sign-in' ? 'Forgot password?' : 'Back to sign in'}</button></>}
    {message && <div className="auth-message" role="status">{message}</div>}
    {client && session && !link && <button className="auth-switch" disabled={busy} onClick={() => {
      void client.auth.signOut().then(({ error }) => {
        if (error) { setMessage('Could not sign out. Try again.'); return }
        sessionStorage.removeItem(pendingPasswordKey)
        setPasswordAccount(null)
        setMessage('')
      })
    }}>Sign out</button>}
  </section></main>
}
