import { useEffect, useId, useRef, useState } from 'react'
import { ChevronDown, LogOut, Settings } from 'lucide-react'
import { PlayerAvatar } from './Avatar'
import type { AvatarId } from './avatars'

export function ProfileMenu({ name, initials, color, avatarId, onSettings, onSignOut }: {
  name: string; initials: string; color: string; avatarId?: AvatarId | null
  onSettings: () => void; onSignOut?: () => Promise<void>
}) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const container = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const id = useId()
  useEffect(() => {
    if (!open) return
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !container.current?.contains(event.target)) setOpen(false)
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setOpen(false); trigger.current?.focus() }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])
  const signOut = async () => {
    if (!onSignOut || busy) return
    setBusy(true)
    try { await onSignOut(); setOpen(false) }
    finally { setBusy(false) }
  }
  return <div className="profile-menu-wrap" ref={container}>
    <button ref={trigger} className="header-profile" aria-label="Profile menu" aria-expanded={open} aria-controls={id} onClick={() => setOpen(value => !value)}>
      <PlayerAvatar id={avatarId} color={color} initials={initials} className="tiny"/><ChevronDown size={15}/>
    </button>
    {open && <div className="profile-popover" id={id}>
      <div className="profile-popover-name"><span>PLAYER PROFILE</span><strong>{name}</strong></div>
      <button onClick={() => { setOpen(false); onSettings() }}><Settings size={16}/> Profile settings</button>
      {onSignOut && <button className="signout-action" disabled={busy} onClick={() => void signOut()}><LogOut size={16}/> {busy ? 'Signing out…' : 'Sign out'}</button>}
    </div>}
  </div>
}
