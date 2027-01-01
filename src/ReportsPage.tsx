import { useCallback, useEffect, useState } from 'react'
import { Copy, Flame, Link, RefreshCw, UserMinus, UserPlus } from 'lucide-react'
import { PlayerAvatar } from './Avatar'
import { normalizeAvatarId, type AvatarId } from './avatars'
import { gameProgress } from './game'
import type { FamilyMember, WorkoutLog } from './domain'
import { TrainingRangeControl, TrainingSummary, useTrainingReport, type ReportingData } from './TrainingProgress'
import { inRange, type DateRange } from './trainingMetrics'
import { supabase } from './lib/supabase'

interface DayActivity { day: string; xp: number }
interface PlayerReport {
  account_id: string
  display_name: string
  avatar_id: string | null
  sessions: number
  activity: DayActivity[]
}
function reportProgress(days: DayActivity[]) {
  const suffix: Record<number, number> = { 50: 1, 45: 2, 35: 4, 25: 0 }
  const logs: WorkoutLog[] = days.filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d.day)).map((d, i) => ({
    id: String(i), memberId: 'you', completedAt: d.day + 'T00:00:00',
    workoutId: suffix[d.xp] === undefined ? 'other' : 'training-report-' + suffix[d.xp],
  }))
  return gameProgress(logs)
}
function localDay(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`
}
function recentDays() {
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date()
    date.setDate(date.getDate() - 6 + index)
    return { key: localDay(date), label: date.toLocaleDateString('en-US', { weekday: 'short' }) }
  })
}
function ReportCard({ name, avatarId, sessions, progress, self, activeDays, range, children }: {
  name: string; avatarId?: AvatarId | null; sessions: number; progress: ReturnType<typeof gameProgress>; self: boolean; activeDays: string[]; range?: DateRange; children?: React.ReactNode
}) {
  const initials = name.trim().split(/\s+/).map(s => s[0]).slice(0, 2).join('').toUpperCase()
  return <article className="report-card">
    <div className="report-head"><PlayerAvatar id={avatarId} initials={initials} className="large"/>
      <div><span className="eyebrow type-meta">{self ? 'YOUR PROFILE' : 'FRIEND'}</span><h2>{name}</h2></div>
    </div>
    <div className="report-stats">
      <div><strong><Flame size={17}/> {progress.streak}</strong><span>Current streak</span></div>
      <div><strong>{progress.bestStreak}</strong><span>Best streak</span></div>
      <div><strong>{sessions}</strong><span>Lifetime sessions</span></div>
    </div>
    {range && <p>{new Set(activeDays.filter(day=>inRange(day,range))).size} active days in the selected range</p>}
    <div className="report-level"><span>Level {progress.level} · {progress.rank}</span><strong>{progress.xp} XP</strong></div>
    <div className="xp-track"><i style={{ width: `${Math.min(100, progress.levelXp / progress.needed * 100)}%` }}/></div>
    <div className="report-week"><span className="eyebrow type-meta">LAST 7 DAYS</span>
      <div>{recentDays().map(day => <span key={day.key} className={activeDays.includes(day.key) ? 'active' : ''} aria-label={`${day.label}: ${activeDays.includes(day.key) ? 'active' : 'no session'}`}>
        <i/>{day.label}
      </span>)}</div>
    </div>
    {children}
  </article>
}

export function ReportsPage({ member, avatarId, logs, cloud, training, onTraining }: {
  member: FamilyMember; avatarId?: AvatarId | null; logs: WorkoutLog[]; cloud: boolean; training:ReportingData; onTraining:()=>void
}) {
  const {today,range,metrics} = useTrainingReport(training,member.id)
  const [reports, setReports] = useState<PlayerReport[]>([])
  const [uid, setUid] = useState('')
  const [loading, setLoading] = useState(cloud)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [code, setCode] = useState('')
  const [invite, setInvite] = useState('')
  const [removing, setRemoving] = useState('')
  const reload = useCallback(async () => {
    if (!cloud || !supabase) return
    setLoading(true); setError('')
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
      const [identity, result] = await Promise.all([supabase.auth.getUser(), supabase.rpc('get_player_reports', { time_zone: tz })])
      if (identity.error || !identity.data.user) throw new Error('Sign in again to view reports.')
      if (result.error) throw new Error(result.error.message)
      setUid(identity.data.user.id); setReports((result.data ?? []) as PlayerReport[])
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not load reports.') }
    finally { setLoading(false) }
  }, [cloud])
  useEffect(() => { void reload() }, [reload])
  const action = async (kind: 'invite' | 'accept' | 'remove', friend?: string) => {
    if (!supabase || busy) return
    setBusy(true); setError(''); setMessage('')
    try {
      if (kind === 'invite') {
        const { data, error: err } = await supabase.rpc('create_friend_invite')
        if (err) throw new Error(err.message)
        setCode(String(data)); setMessage('Invite created. Share the code with one friend; it expires in 7 days.')
      } else {
        const result = kind === 'accept'
          ? await supabase.rpc('accept_friend_invite', { invite_code: invite.trim() })
          : await supabase.rpc('remove_player_friend', { friend_id: friend })
        if (result.error) throw new Error(result.error.message)
        setInvite(''); setRemoving(''); setMessage(kind === 'accept' ? 'Friend connected.' : 'Friend removed.')
        await reload()
      }
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not update friends.') }
    finally { setBusy(false) }
  }
  const copy = async () => {
    try { await navigator.clipboard.writeText(code); setMessage('Invite code copied.') }
    catch { setMessage('Select and copy the code shown below.') }
  }
  return <>
    <div className="welcome-row"><div><div className="eyebrow">PLAYER NETWORK</div><h1>Reports<span>.</span></h1><p className="lead">Your private training report and shared player activity.</p></div>
      {cloud && <button className="secondary-button" disabled={loading} onClick={() => void reload()}><RefreshCw size={15}/> Refresh</button>}</div>
    <div className="training-progress">
      <TrainingRangeControl period={training.period} today={today} onChange={training.onPeriod}/>
      {!range ? <p role="status">Choose an ordered date range ending today or earlier, up to 366 days.</p>
        : metrics ? <TrainingSummary metrics={metrics} range={range} onOpen={onTraining}/>
        : <p role="status">Waiting for your private training history.</p>}
    </div>
    {cloud ? <section className="settings-section friend-controls">
      <div className="eyebrow">FRIENDS</div><h2>Connect with a friend</h2>
      <p>Connect existing accounts with a friend code. Friends can see your streak, level, XP and session count.</p>
      <button className="secondary-button" disabled={busy} onClick={() => void action('invite')}><UserPlus size={16}/> Create invite code</button>
      {code && <div className="friend-code"><code>{code}</code><button className="icon-button" onClick={() => void copy()} aria-label="Copy invite code"><Copy size={16}/></button></div>}
      <form className="friend-accept" onSubmit={e => { e.preventDefault(); void action('accept') }}>
        <label>Friend invite code<input value={invite} onChange={e => setInvite(e.target.value)} required placeholder="Paste code" maxLength={100}/></label>
        <button className="primary-button" disabled={busy || !invite.trim()}><Link size={16}/> Connect</button>
      </form>
    </section> : <div className="family-note"><UserPlus size={18}/><span>Friend connections are available in the signed-in app. Local mode shows your own report.</span></div>}
    {error && <p role="alert" className="appearance-error">Could not update reports: {error}. If this is a new setup, apply the individual friends migration.</p>}
    {message && <p role="status">{message}</p>}
    <div className="section-title"><div><div className="eyebrow">SHARED GAME ACTIVITY</div><h2>Player activity</h2></div></div>
    {loading ? <p>Loading reports…</p> : cloud && reports.length ? <div className="report-grid">
      {[...reports].sort((a,b) => Number(b.account_id === uid) - Number(a.account_id === uid)).map(report => <ReportCard key={report.account_id}
        name={report.display_name} avatarId={normalizeAvatarId(report.avatar_id)} sessions={Number(report.sessions)}
        progress={reportProgress(Array.isArray(report.activity) ? report.activity : [])} activeDays={(Array.isArray(report.activity) ? report.activity : []).map(d => d.day)} self={report.account_id === uid} range={range}>
        {report.account_id !== uid && <div className="report-actions">{removing === report.account_id
          ? <><span>Remove this friend?</span><button className="secondary-button" disabled={busy} onClick={() => setRemoving('')}>Cancel</button>
            <button className="secondary-button" disabled={busy} onClick={() => void action('remove', report.account_id)}>Remove</button></>
          : <button className="text-link" onClick={() => setRemoving(report.account_id)}><UserMinus size={15}/> Remove friend</button>}</div>}
      </ReportCard>)}
    </div> : <div className="report-grid"><ReportCard name={member.name} avatarId={avatarId} sessions={logs.length} progress={gameProgress(logs)} activeDays={logs.map(log => localDay(new Date(log.completedAt)))} range={range} self/></div>}
  </>
}
