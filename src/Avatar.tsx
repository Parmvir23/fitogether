import { useEffect, useState, type CSSProperties } from 'react'
import { Check, Image as ImageIcon, LayoutGrid, List } from 'lucide-react'
import { avatars, getAvatar, type AvatarId } from './avatars'
import type { TrainingPreferences } from './training'

export function PlayerAvatar({ id, initials, color = '#a78bfa', className = '' }: {
  id?: AvatarId | null; initials: string; color?: string; className?: string
}) {
  const avatar = getAvatar(id)
  return <span className={`avatar ${avatar ? 'has-portrait' : ''} ${className}`} style={{ '--avatar': avatar?.color ?? color } as CSSProperties}>
    {avatar ? <img src={avatar.portraitSrc} alt="" /> : initials}
  </span>
}

export function AppearanceSettings({ value, editable, onSave, onDirtyChange }: {
  onDirtyChange?: (dirty: boolean) => void
  value: TrainingPreferences; editable: boolean; onSave: (value: TrainingPreferences) => Promise<void>
}) {
  const [selected, setSelected] = useState<AvatarId | null>(value.avatarId)
  const [view, setView] = useState(value.workoutView)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const dirty = selected !== value.avatarId || view !== value.workoutView
  useEffect(() => { onDirtyChange?.(dirty || busy); return () => onDirtyChange?.(false) }, [dirty, busy, onDirtyChange])
  const save = async () => {
    setBusy(true); setError('')
    try { await onSave({ ...value, avatarId: selected, workoutView: view }) }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not save appearance.') }
    finally { setBusy(false) }
  }
  return <section className="settings-section appearance-settings" id="appearance-settings">
    <div className="eyebrow">PLAYER CUSTOMIZATION</div><h2>Avatar & workout view</h2>
    <p>Choose your own crew member and how you preview your movements.</p>
    <div className="avatar-picker" aria-label="Choose an avatar">
      {avatars.map(avatar => <button key={avatar.id} type="button" className={`avatar-option ${selected === avatar.id ? 'chosen' : ''}`}
        style={{ '--choice-color': avatar.color } as CSSProperties} disabled={!editable || busy} aria-pressed={selected === avatar.id}
        onClick={() => setSelected(avatar.id)}>
        <img src={getAvatar(avatar.id)!.src} alt={avatar.description}/>
        <span><strong>{avatar.name}</strong><small>{avatar.description}</small></span>
        {selected === avatar.id && <i><Check size={15}/></i>}
      </button>)}
    </div>
    <div className="appearance-view"><strong><ImageIcon size={16}/> Movement previews</strong>
      <div className="view-switch" role="group" aria-label="Movement preview layout">
        <button type="button" disabled={!editable || busy} aria-pressed={view === 'cards'} onClick={() => setView('cards')}><LayoutGrid size={16}/> Cards</button>
        <button type="button" disabled={!editable || busy} aria-pressed={view === 'list'} onClick={() => setView('list')}><List size={16}/> List</button>
      </div>
    </div>
    {!editable && <p>Only the profile owner can change these settings.</p>}
    {error ? <p role="alert" className="appearance-error">{error}</p> : <p role="status">{dirty ? 'Unsaved appearance changes' : 'Appearance saved'}</p>}
    <button className="primary-button" disabled={!editable || !dirty || busy} onClick={() => void save()}>{busy ? 'Saving…' : 'Save appearance'}</button>
  </section>
}
