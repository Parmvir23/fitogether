import { useEffect, useState } from 'react'
import { supabase } from './lib/supabase'

export function FamilyInvitePanel() {
  const [allowed, setAllowed] = useState(false)
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    let active = true
    void supabase?.rpc('can_invite_fitogether').then(({ data }) => {
      if (active) setAllowed(data === true)
    })
    return () => { active = false }
  }, [])

  if (!allowed) return null
  const sendInvite = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!supabase) return
    setBusy(true)
    setMessage('')
    try {
      const { error } = await supabase.functions.invoke('invite-family-member', { body: { email: email.trim() } })
      if (error) throw new Error()
      setEmail('')
      setMessage('Invitation sent.')
    } catch {
      setMessage('The invitation could not be sent. Check the address and whether an invitation is already pending.')
    } finally { setBusy(false) }
  }
  return <section className="settings-section training-settings">
    <h2>Invite a family member</h2>
    <p>They’ll receive an email to create a password for their own account.</p>
    <form className="auth-form" onSubmit={sendInvite}>
      <label>Email address<input type="email" value={email} onChange={event => setEmail(event.target.value)} maxLength={254} required/></label>
      <button className="primary-button" disabled={busy}>{busy ? 'Sending…' : 'Send invitation'}</button>
    </form>
    {message && <p role="status">{message}</p>}
  </section>
}
