import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from './lib/supabase'

type Account = { id: string; name: string; email: string | null; suspended: boolean; administrator: boolean }
type Invitation = { id: string; email: string; expiresAt: string }
type Roster = { accounts: Account[]; invitations: Invitation[] }

export function AdminPage() {
  const [roster, setRoster] = useState<Roster | null>(null)
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  const [message, setMessage] = useState('')
  const [loadError, setLoadError] = useState(false)
  const load = useCallback(async (signal?: AbortSignal) => {
    if (!supabase) return
    const query = supabase.rpc('fitogether_admin_roster')
    const { data, error } = await (signal ? query.abortSignal(signal) : query)
    if (signal?.aborted) return
    setLoadError(!!error)
    setRoster(error ? null : data as Roster)
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    void load(controller.signal)
    return () => controller.abort()
  }, [load])

  async function run(action: () => PromiseLike<{ error: unknown }>, success: string, onSuccess?: () => void) {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setMessage('')
    try {
      const { error } = await action()
      if (error) throw new Error()
      onSuccess?.()
      setMessage(success)
      await load()
    } catch {
      setMessage('The change could not be saved. Refresh and try again.')
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  const client = supabase
  if (!client) return null
  const invite = (address: string, onSuccess?: () => void) => run(
    () => client.functions.invoke('invite-family-member', { body: { email: address } }), 'Invitation sent.', onSuccess,
  )

  return <div className="admin-hub">
    <div className="welcome-row"><h1>Admin<span>.</span></h1><button className="secondary-button" disabled={busy} onClick={() => void load()}>Refresh</button></div>
    <section className="settings-section training-settings admin-page">
      <h2>Invite a family member</h2>
      <p>Send an account invitation by email. New members choose their own password and can connect with friends later in Reports.</p>
      <form className="auth-form" onSubmit={event => { event.preventDefault(); void invite(email.trim(), () => setEmail('')) }}>
        <label>Email address<input type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} maxLength={254} required/></label>
        <button className="primary-button" disabled={busy}>{busy ? 'Please wait…' : 'Send invitation'}</button>
      </form>
      {message && <p role="status">{message}</p>}
    </section>
    {loadError && <p role="alert">Account details could not load. Refresh to try again.</p>}
    {roster && <>
      <section className="settings-section training-settings admin-account-list">
        <h2>Accounts</h2>
        {!roster.accounts.length && <p>No accounts to display.</p>}
        <ul className="admin-roster">
          {roster.accounts.map(account => <li key={account.id} className="admin-roster-row">
            <div className="admin-person"><strong>{account.name}</strong><small>{account.email ?? 'No email listed'}</small></div>
            <div className="admin-account-tags">
              <span className="admin-pill">{account.administrator ? 'Admin' : 'Member'}</span>
              <span className={`admin-pill ${account.suspended ? 'status-suspended' : 'status-active'}`}>{account.suspended ? 'Suspended' : 'Active'}</span>
            </div>
            {!account.administrator && <div className="admin-actions" role="group" aria-label={`Access for ${account.name}`}>
              <button className={`secondary-button ${account.suspended ? '' : 'admin-suspend'}`} disabled={busy} onClick={() => void run(
                () => client.functions.invoke('invite-family-member', { body: { action: account.suspended ? 'restore' : 'suspend', accountId: account.id } }),
                account.suspended ? 'Access restored.' : 'Account suspended.',
              )}>{account.suspended ? 'Restore access' : 'Suspend access'}</button>
            </div>}
          </li>)}
        </ul>
      </section>
      <section className="settings-section training-settings admin-account-list">
        <h2>Pending invitations</h2>
        {!roster.invitations.length && <p>No pending invitations.</p>}
        <ul className="admin-roster">
        {roster.invitations.map(item => {
          const expired = Date.parse(item.expiresAt) <= Date.now()
          return <li key={item.id} className="admin-roster-row">
            <div className="admin-person"><strong>{item.email}</strong>
              <small>{expired ? 'Invitation expired' : `Expires ${new Date(item.expiresAt).toLocaleString()}`}</small>
            </div>
            <div className="admin-actions" role="group" aria-label="Invitation actions">
              {expired && <button className="secondary-button" disabled={busy} onClick={() => void invite(item.email)}>Resend</button>}
              <button className="secondary-button" disabled={busy} onClick={() => void run(async () => {
                const { data, error } = await client.rpc('revoke_fitogether_invitation', { delivery_id: item.id })
                return { error: error ?? (data !== true ? 'Already handled' : null) }
              }, 'Invitation revoked.')}>Revoke</button>
            </div>
          </li>
        })}
        </ul>
      </section>
    </>}
  </div>
}
