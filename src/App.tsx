import { useEffect, useState } from 'react'
import { Activity, ArrowRight, BarChart3, CalendarDays, Check, ChevronDown, CircleHelp, Clock3, Dumbbell, Footprints, Heart, House, Library, Menu, MoveUpRight, Play, ShieldCheck, Sparkles, X, Moon, Sun, Trophy } from 'lucide-react'
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { members, recommendProgress, type Exercise, type FamilyMember, type MemberId, type WorkoutLog, type WorkoutPlan, type PerformanceEntry } from './domain'
import { buildTrainingWeek, defaultPreferences, exerciseLibrary, readPreferences, needsStrengthRecovery, trainingStage, weekStart, type TrainingPreferences } from './training'
import { TrainingSettings } from './TrainingSettings'
import { AppearanceSettings, PlayerAvatar } from './Avatar'
import { ReportsPage } from './ReportsPage'
import { ProfileMenu } from './ProfileMenu'
import { MovementOverview, WorkoutSession } from './WorkoutSession'
import { draftKey, readDraft, removeDraft, writeDraft } from './sessionDraft'
import { availableQuestXp, gameProgress } from './game'
import { AchievementPreview, AchievementsPage, PlayerPanel, QuestHero } from './GameUI'
import { supabase } from './lib/supabase'
import { exerciseDemo } from './exerciseMedia'
import { hasIllustration, MovementIllustration } from './MovementIllustration'
import { MovementGuide } from './MovementGuide'
import { ExerciseLibraryPage } from './ExerciseLibraryPage'
import { ProgressBenchmarks } from './ProgressBenchmarks'
import { MobilityPage, saveMobilityCloud } from './MobilityPage'
import { localDay, type MobilityLog, type MobilitySession, type MobilityType } from './mobility'

type Page = 'Today' | 'Mobility' | 'Workouts' | 'Reports' | 'Library' | 'Progress' | 'Achievements' | 'Calendar' | 'Settings'
const nav: { label: Page; icon: typeof House }[] = [
  { label: 'Today', icon: House }, { label: 'Workouts', icon: Dumbbell }, { label: 'Reports', icon: BarChart3 },
  { label: 'Mobility', icon: Sun }, { label: 'Library', icon: Library }, { label: 'Progress', icon: Activity }, { label: 'Achievements', icon: Trophy }, { label: 'Calendar', icon: CalendarDays }, { label: 'Settings', icon: CircleHelp },
]
const weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const fullDay = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const dailyQuotes = [
  { text: 'ਮਨਿ ਜੀਤੈ ਜਗੁ ਜੀਤੁ ॥', meaning: 'Conquer your mind, and you conquer the world.', source: 'Japji Sahib · Ang 6' },
  { text: 'ਮੰਦਾ ਕਿਸੈ ਨ ਆਖੀਐ; ਪੜਿ ਅਖਰੁ ਏਹੋ ਬੁਝੀਐ ॥', meaning: 'Call no one bad; understand this through wisdom.', source: 'Sri Guru Granth Sahib · Ang 473' },
  { text: 'ਸਰਬੱਤ ਦਾ ਭਲਾ', meaning: 'May there be welfare for all.', source: 'Sikh daily prayer' },
  { text: 'ਨਾਨਕ ਨਾਮ ਚੜ੍ਹਦੀ ਕਲਾ', meaning: 'Through the Naam, may spirits remain uplifted.', source: 'Ardas' },
]
const dailyQuote = dailyQuotes[Math.floor(Date.now() / 86400000) % dailyQuotes.length]!
const allExercises: Exercise[] = exerciseLibrary

function Illustration({ exercise, compact = false, onOpen }: { exercise: Exercise; compact?: boolean; onOpen: (exercise: Exercise) => void }) {
  if (hasIllustration(exercise.id)) return <button className="exercise-art" onClick={() => onOpen(exercise)}><MovementIllustration id={exercise.id} name={exercise.name}/></button>
  if (exercise.demoUrl) return <button className="exercise-art" onClick={() => onOpen(exercise)}>Open demonstration</button>
  const demo = exerciseDemo(exercise)
  const singleImage = demo.start === demo.end
  return <button type="button" className={`exercise-art ${compact ? 'small' : ''}`} aria-label={`Open demonstration for ${exercise.name}`} onClick={() => onOpen(exercise)}>
    <span className={`exercise-art-frames ${compact || singleImage ? 'single-frame' : ''}`}><img src={demo.start} alt="" loading="lazy"/>{!compact && !singleImage && <img src={demo.end} alt="" loading="lazy"/>}</span>
    <span className="exercise-art-hint">View movement</span>
  </button>
}

export interface CloudIdentity { familyId: string; memberKey: string }
interface PrivateProfile { age: number | null; completed: boolean }
function readLocalProfiles(): Partial<Record<MemberId, PrivateProfile>> {
  try {
    const raw = JSON.parse(localStorage.getItem('fitogether-private-profiles') ?? '{}') as Partial<Record<MemberId, PrivateProfile>>
    return Object.fromEntries(members.filter(m => raw[m.id]).map(m => {
      const p = raw[m.id]!
      return [m.id, { age: Number.isInteger(p.age) && p.age! >= 18 && p.age! <= 120 ? p.age : null, completed: p.completed === true }]
    }))
  } catch { return {} }
}

function App({ cloudIdentity }: { cloudIdentity?: CloudIdentity }) {
  const [page, setPage] = useState<Page>('Today')
  const [memberId] = useState<MemberId>(() => {
    if (cloudIdentity && members.some((member) => member.id === cloudIdentity.memberKey)) return cloudIdentity.memberKey as MemberId
    try { const id = localStorage.getItem('fitogether-member'); return members.find((m) => m.id === id)?.id ?? 'you' } catch { return 'you' }
  })
  const [profileMembers, setProfileMembers] = useState(() => members.filter(m => m.id === memberId).map(m => {
    if (cloudIdentity) return { ...m, name: 'You', initials: 'Y' }
    try {
      const name = localStorage.getItem('fitogether-player-name-' + m.id) || m.name
      return { ...m, name, initials: name.split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase() }
    } catch { return m }
  }))
  const [logs, setLogs] = useState<WorkoutLog[]>(() => {
  if (cloudIdentity) return []
  try { const raw: unknown = JSON.parse(localStorage.getItem('fitogether-logs') ?? '[]'); return Array.isArray(raw) ? raw.filter((x): x is WorkoutLog => typeof x === 'object' && x !== null && 'memberId' in x && members.some((m) => m.id === x.memberId) && 'id' in x && typeof x.id === 'string' && 'completedAt' in x && typeof x.completedAt === 'string') : [] } catch { return [] }
  })
  const [preferences, setPreferences] = useState<Partial<Record<MemberId, TrainingPreferences>>>(() => {
    if (cloudIdentity) return {}
    try {
      const raw = JSON.parse(localStorage.getItem('fitogether-training-preferences') ?? '{}') as Record<string, unknown>
      return Object.fromEntries(members.filter(m => raw[m.id]).map(m => [m.id, readPreferences(raw[m.id])]))
    } catch { return {} }
  })
  const [profiles, setProfiles] = useState<Partial<Record<MemberId, PrivateProfile>>>(() => cloudIdentity ? {} : readLocalProfiles())
  const [profileReady, setProfileReady] = useState(!cloudIdentity)
  const [profileError, setProfileError] = useState(false)
  const [showSetup, setShowSetup] = useState(false)
  const [sessionPlan, setSessionPlan] = useState<WorkoutPlan | null>(null)
  const [performance, setPerformance] = useState<PerformanceEntry[]>([])
  const [demoExercise, setDemoExercise] = useState<Exercise | null>(null)
  const [checked, setChecked] = useState<string[]>([])
  const [discomfort, setDiscomfort] = useState(false)
  const [rpe, setRpe] = useState(5)
  const mobilityKey = 'fitogether-mobility-v1:' + memberId
  const [mobilityHistory, setMobilityHistory] = useState<MobilityLog[]>(() => {
    if (cloudIdentity) return []
    try { const value: unknown = JSON.parse(localStorage.getItem(mobilityKey) ?? '[]'); return Array.isArray(value) ? value : [] } catch { return [] }
  })
  useEffect(() => {
    if (!cloudIdentity || !supabase) return
    let active = true
    void supabase.from('mobility_sessions').select('id,session_type,local_day,duration,regions,exercise_ids,completed_at').order('local_day').then(({ data, error }) => {
      if (!active) return
      if (error) { setNotice('Mobility history could not be loaded. Check the database migration.'); return }
      setMobilityHistory((data ?? []).map(row => ({ id: row.id, type: row.session_type, day: row.local_day, minutes: row.duration, regions: row.regions, exerciseIds: row.exercise_ids, completedAt: row.completed_at })))
    })
    return () => { active = false }
  }, [cloudIdentity])
  const completeMobility = async (session: MobilitySession) => {
    const completedAt = new Date().toISOString()
    const entry: MobilityLog = cloudIdentity ? await saveMobilityCloud(session) : {
      id: crypto.randomUUID(), type: session.type, day: localDay(), minutes: session.minutes, regions: session.regions,
      exerciseIds: session.steps.map(s => s.exercise.id), completedAt
    }
    const next = [...mobilityHistory.filter(h => h.type !== entry.type || h.day !== entry.day), entry]
    if (!cloudIdentity) localStorage.setItem(mobilityKey, JSON.stringify(next))
    setMobilityHistory(next)
  }
  const openMobilityGuide = (id: string) => { const e = exerciseLibrary.find(x => x.id === id); if (e) setDemoExercise(e) }
  const [mobilityType, setMobilityType] = useState<MobilityType>('morning')
  const [returnWorkout, setReturnWorkout] = useState<string | null>(null)
  const [mobileMenu, setMobileMenu] = useState(false)
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try { return localStorage.getItem('fitogether-theme') === 'light' ? 'light' : 'dark' } catch { return 'dark' }
  })
  const [notice, setNotice] = useState('')
  const [reminderEnabled, setReminderEnabled] = useState(() => localStorage.getItem('fitogether-bedtime-reminder') === 'on')
  const [reminderTime, setReminderTime] = useState(() => localStorage.getItem('fitogether-bedtime-time') ?? '21:00')
  useEffect(() => {
    if (!cloudIdentity || !supabase) return
    let active = true
    void supabase.from('family_members').select('member_key, display_name').eq('family_id', cloudIdentity.familyId).eq('member_key', cloudIdentity.memberKey).then(({ data }) => {
      if (!active || !data) return
      setProfileMembers(members.filter(person => person.id === cloudIdentity.memberKey).map(person => {
        const row = data.find(r => r.member_key === person.id)
        const name = row?.display_name?.trim() || person.name
        return { ...person, name, initials: name.split(/\s+/).map((part: string) => part[0]).slice(0, 2).join('').toUpperCase() }
      }))
    })
    return () => { active = false }
  }, [cloudIdentity])
  useEffect(() => {
    if (!cloudIdentity || !supabase) return
    let active = true
    void supabase.from('workout_logs').select('id, member_key, workout_id, completed_at, rpe, discomfort, performance, exercise_ids').eq('family_id', cloudIdentity.familyId).eq('member_key', cloudIdentity.memberKey).order('completed_at').then(({ data, error }) => {
      if (!active) return
      if (error) { setNotice(`Could not load your workouts: ${error.message}`); return }
      const loaded: WorkoutLog[] = (data ?? []).flatMap((row) => {
        if (!members.some((person) => person.id === row.member_key) || typeof row.id !== 'string' || typeof row.workout_id !== 'string' || typeof row.completed_at !== 'string') return []
        return [{ id: row.id, memberId: row.member_key as MemberId, workoutId: row.workout_id, completedAt: row.completed_at, rpe: row.rpe ?? undefined, discomfort: row.discomfort, exerciseIds: Array.isArray(row.exercise_ids) ? row.exercise_ids as string[] : [], performance: Array.isArray(row.performance) ? row.performance as PerformanceEntry[] : [] }]
      })
      setLogs(loaded)
    })
    return () => { active = false }
  }, [cloudIdentity])
  useEffect(() => {
    if (!cloudIdentity || !supabase) return
    let active = true
    void supabase.from('family_training_preferences').select('member_key, preferences').eq('family_id', cloudIdentity.familyId).eq('member_key', cloudIdentity.memberKey).then(({ data, error }) => {
      if (!active) return
      if (error) { setNotice('Training preferences could not be loaded. Apply the training preferences database migration.'); return }
      const loaded: Partial<Record<MemberId, TrainingPreferences>> = {}
      for (const row of data ?? []) {
        const person = members.find(m => m.id === row.member_key)
        if (person) loaded[person.id] = readPreferences(row.preferences)
      }
      setPreferences(loaded)
    })
    return () => { active = false }
  }, [cloudIdentity])
  useEffect(() => {
    if (!cloudIdentity || !supabase) return
    let active = true
    void supabase.from('private_training_profiles').select('age, setup_completed_at')
      .eq('family_id', cloudIdentity.familyId).eq('member_key', cloudIdentity.memberKey).maybeSingle().then(({ data, error }) => {
        if (!active) return
        if (error) { setNotice('Profile setup could not load. Apply the private training profiles migration.'); setProfileError(true); setProfileReady(false); return }
        const person = members.find(m => m.id === cloudIdentity.memberKey)
        if (person && data) setProfiles({ [person.id]: { age: data.age ?? null, completed: !!data.setup_completed_at } })
        setProfileReady(true)
      })
    return () => { active = false }
  }, [cloudIdentity])
  useEffect(() => {
    const canEdit = !cloudIdentity || cloudIdentity.memberKey === memberId
    setShowSetup(profileReady && canEdit && !profiles[memberId]?.completed)
  }, [profileReady, cloudIdentity, memberId, profiles])
  const savePreferences = async (value: TrainingPreferences) => {
    if (cloudIdentity) {
      if (!supabase || memberId !== cloudIdentity.memberKey) throw new Error('Only the profile owner can save preferences.')
      const { error } = await supabase.from('family_training_preferences').upsert({
        family_id: cloudIdentity.familyId, member_key: memberId, preferences: value, updated_at: new Date().toISOString()
      }, { onConflict: 'family_id,member_key' })
      if (error) throw new Error('Could not save preferences: ' + error.message)
    }
    const next = { ...preferences, [memberId]: value }
    setPreferences(next)
    if (!cloudIdentity) localStorage.setItem('fitogether-training-preferences', JSON.stringify(next))
  }
  const saveTrainingProfile = async (value: TrainingPreferences, age: number | null) => {
    if (cloudIdentity && memberId !== cloudIdentity.memberKey) throw new Error('Only the profile owner can edit these details.')
    await savePreferences(value)
    if (cloudIdentity) {
      if (!supabase) throw new Error('Cloud storage is unavailable.')
      const { error } = await supabase.from('private_training_profiles').upsert({
        family_id: cloudIdentity.familyId, member_key: memberId, age, setup_completed_at: new Date().toISOString()
      }, { onConflict: 'family_id,member_key' })
      if (error) throw new Error('Could not save private profile: ' + error.message)
    }
    const next = { ...profiles, [memberId]: { age, completed: true } }
    setProfiles(next)
    if (!cloudIdentity) localStorage.setItem('fitogether-private-profiles', JSON.stringify(next))
    setShowSetup(false)
    setNotice('Training profile saved.')
    window.setTimeout(() => setNotice(''), 3200)
  }
  useEffect(() => {
    if (!reminderEnabled) return
    const checkReminder = () => {
      const now = new Date()
      const [hour, minute] = reminderTime.split(':').map(Number)
      const dayKey = `fitogether-stretch-reminded-${now.toDateString()}`
      if (now.getHours() === hour && now.getMinutes() === minute && localStorage.getItem(dayKey) !== 'yes') {
        localStorage.setItem(dayKey, 'yes')
        if ('Notification' in window && Notification.permission === 'granted') new Notification('Fitogether stretch break', { body: 'Take a few minutes for your bedtime stretches.' })
        else setNotice('Time for your bedtime stretches. Take a few gentle minutes to unwind.')
      }
    }
    checkReminder()
    const interval = window.setInterval(checkReminder, 30000)
    return () => window.clearInterval(interval)
  }, [reminderEnabled, reminderTime])
  const member = profileMembers.find((item) => item.id === memberId) ?? profileMembers[0]!
  const today = new Date()
  const day = today.getDay()
  const prefs = preferences[memberId] ?? defaultPreferences
  useEffect(() => {
    if (sessionPlan) writeDraft(draftKey(cloudIdentity?.familyId, memberId, sessionPlan.id), prefs, sessionPlan, checked, performance, rpe, discomfort)
  }, [sessionPlan, memberId, cloudIdentity?.familyId, prefs, checked, performance, rpe, discomfort])
  const weekPlans = buildTrainingWeek(prefs, logs, memberId, today)
  const getPlan = (weekday: number): WorkoutPlan => weekPlans[weekday]!
  const todaysPlan = getPlan(day)
  const activePlan = sessionPlan
  const stage = trainingStage(logs, memberId, today)
  const memberLogs = logs.filter((log) => log.memberId === member.id)
  const player = gameProgress(memberLogs, today)
  const weekLogs = memberLogs.filter((log) => new Date(log.completedAt).getTime() >= startOfWeek(today).getTime())
  const recent = memberLogs.filter(l => l.workoutId.startsWith('training-')).slice(-3)
  const recommendation = recent.some(l => l.discomfort)
    ? { label: 'Hold this stage', detail: 'You reported discomfort. Choose a comfortable variation and seek guidance if symptoms persist.', safe: false }
    : { label: `Stage ${stage + 1} of 4`, detail: 'Your next week adjusts after at least two comfortable strength days in a week. Keep effort manageable.', safe: stage > 0 }
  const saveName = async (name: string) => {
    const cleaned = name.trim()
    if (!cleaned || cleaned.length > 80) throw new Error('Enter a name up to 80 characters.')
    if (cloudIdentity) {
      if (!supabase) throw new Error('Cloud storage is unavailable.')
      const { error } = await supabase.rpc('update_player_name', { display_name: cleaned })
      if (error) throw new Error(error.message)
    } else localStorage.setItem('fitogether-player-name-' + memberId, cleaned)
    setProfileMembers(current => current.map(person => ({ ...person, name: cleaned, initials: cleaned.split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase() })))
  }
  const saveLog = async () => {
    if (!activePlan || checked.length < activePlan.exercises.length) return
    const completedAt = new Date().toISOString()
    const exerciseIds = activePlan.exercises.map(e => e.id)
    if (cloudIdentity && supabase) {
      if (memberId !== cloudIdentity.memberKey) throw new Error('Sign in to your own profile.')
      const { data: { user }, error: authError } = await supabase.auth.getUser()
      if (authError || !user) throw new Error('Please sign in again to save your workout.')
      const { data, error } = await supabase.from('workout_logs').insert({ created_by: user.id, family_id: cloudIdentity.familyId, member_key: cloudIdentity.memberKey, workout_id: activePlan.id, completed_at: completedAt, rpe, discomfort, performance, exercise_ids: exerciseIds }).select('id').single()
      if (error) throw new Error(error.message)
      const record: WorkoutLog = { id: data.id, memberId, workoutId: activePlan.id, completedAt, rpe, discomfort, exerciseIds, performance }
      setLogs((current) => [...current, record])
    } else {
      const record: WorkoutLog = { id: crypto.randomUUID(), memberId, workoutId: activePlan.id, completedAt, rpe, discomfort, exerciseIds, performance }
      const next = [...logs, record]; setLogs(next); localStorage.setItem('fitogether-logs', JSON.stringify(next))
    }
    const after = gameProgress([...memberLogs, { id: 'pending', memberId, workoutId: activePlan.id, completedAt, rpe, discomfort, performance }], new Date())
    const earned = after.xp - player.xp
    const unlocked = after.achievements.filter(a => a.current >= a.goal && !player.achievements.some(b => b.id === a.id && b.current >= b.goal))
    const rewards = [earned > 0 ? `+${earned} XP` : '', after.level > player.level ? `Level ${after.level} reached` : '', ...unlocked.map(a => `Badge: ${a.name}`)].filter(Boolean)
    removeDraft(draftKey(cloudIdentity?.familyId, memberId, activePlan.id))
    setSessionPlan(null); setChecked([]); setPerformance([])
    setNotice(`Quest complete${rewards.length ? ' · ' + rewards.join(' · ') : ''}`)
    window.setTimeout(() => setNotice(''), 6500)
  }
  const begin = (id?: string) => {
    setNotice('')
    if (cloudIdentity && memberId !== cloudIdentity.memberKey) { setNotice('Sign in to your own profile to log a workout.'); return }
    const plan = weekPlans.find(p => p.id === id) ?? todaysPlan
    if (plan.kind === 'strength' && needsStrengthRecovery(logs, memberId)) { setNotice('You trained strength recently. Choose a mobility or recovery session today.'); return }
    if (!plan.exercises.length) { setNotice('No compatible exercises are available. Review your preferences in the library.'); return }
    const draft = readDraft(draftKey(cloudIdentity?.familyId, memberId, plan.id), prefs, plan)
    setSessionPlan(draft?.plan ?? plan)
    setChecked(draft?.checked ?? []); setPerformance(draft?.performance ?? [])
    setDiscomfort(draft?.discomfort ?? false); setRpe(draft?.rpe ?? 5)
  }
  const swapExercise = (oldId: string, next: Exercise) => {
    setSessionPlan(current => current ? { ...current, exercises: current.exercises.map(e => e.id === oldId ? next : e) } : current)
    setChecked(current => current.filter(id => id !== oldId))
    setPerformance(current => current.filter(e => e.exerciseId !== oldId))
  }
  const skipExercise = (id: string) => {
    setSessionPlan(current => current && current.exercises.length > 1 ? { ...current, exercises: current.exercises.filter(e => e.id !== id) } : current)
    setChecked(current => current.filter(x => x !== id))
    setPerformance(current => current.filter(e => e.exerciseId !== id))
  }
  const logPerformance = (entry: PerformanceEntry) => setPerformance(current => [...current.filter(e => e.exerciseId !== entry.exerciseId), entry])
  const complete = (id: string) => logs.some((log) => log.memberId === memberId && log.workoutId === id)

  const signOut = async () => {
    if (!supabase) return
    const { error } = await supabase.auth.signOut()
    if (error) setNotice('Could not sign out: ' + error.message)
  }
  const toggleTheme = () => setTheme((current) => { const next = current === 'light' ? 'dark' : 'light'; localStorage.setItem('fitogether-theme', next); return next })
  return <div className={`app-shell ${theme === 'dark' ? 'theme-dark' : ''}`}>
    <aside className={`sidebar ${mobileMenu ? 'open' : ''}`}>
      <div className="brand"><span className="brand-mark"><Activity size={20}/></span><span>fitogether<span className="brand-dot">.</span></span><button className="icon-button close-menu" onClick={() => setMobileMenu(false)} aria-label="Close menu"><X size={18}/></button></div>
      <div className="family-label">YOUR PROFILE</div>
      <button className="member-item selected" onClick={() => { setPage('Settings'); setMobileMenu(false) }}><PlayerAvatar id={prefs.avatarId} color={member.color} initials={member.initials}/><span className="member-name">{member.name}</span><span className="online-dot"/></button>
      <div className="sidebar-divider"/>
      <nav className="main-nav" aria-label="Main navigation">{nav.map(({ label, icon: Icon }) => <button key={label} className={`nav-item ${page === label ? 'active' : ''}`} onClick={() => { setPage(label); setMobileMenu(false) }}><Icon size={18}/><span>{label}</span>{label === 'Today' && page === 'Today' && <span className="nav-marker"/>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="family-quote"><span className="quote-mark">“</span><p lang="pa">{dailyQuote.text}</p><p>{dailyQuote.meaning}</p><span>{dailyQuote.source}</span></div><button className="invite-button" onClick={() => { setPage('Reports'); setMobileMenu(false) }}><BarChart3 size={16}/> Friends & reports</button><div className="sidebar-foot"><ShieldCheck size={14}/> Your player profile</div></div>
    </aside>
    {mobileMenu && <button className="scrim" aria-label="Close navigation" onClick={() => setMobileMenu(false)}/>}
    <main className="main-area">
      <header className="topbar"><div className="topbar-left"><button className="icon-button mobile-menu-button" onClick={() => setMobileMenu(true)} aria-label="Open menu"><Menu size={20}/></button><span className="breadcrumbs">Player space <span>/</span> {page}</span></div><div className="topbar-right"><div className="today-date">{today.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}</div><button className="icon-button theme-toggle" onClick={toggleTheme} aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`} title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}>{theme === 'light' ? <Moon size={17}/> : <Sun size={17}/>}</button><ProfileMenu name={member.name} initials={member.initials} color={member.color} avatarId={prefs.avatarId} onSettings={() => setPage('Settings')} onSignOut={cloudIdentity ? signOut : undefined}/></div></header>
      <div className="page-content">
        {profileError && <div className="setup-banner" role="alert"><div><strong>Database setup needed</strong><span>Apply the private training profiles migration in Supabase, then reload.</span></div></div>}
        {page === 'Today' && profileReady && (!cloudIdentity || cloudIdentity.memberKey === memberId) && !profiles[memberId]?.completed &&
          <div className="setup-banner"><div><strong>Finish your training setup</strong><span>Choose your fitness level, equipment and session length.</span></div><button className="secondary-button" onClick={() => setShowSetup(true)}>Open checklist <ArrowRight size={15}/></button></div>}
        {page === 'Today' && <TodayPage preferences={preferences} onChooseAvatar={() => { setPage('Settings'); window.setTimeout(() => document.getElementById('appearance-settings')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80) }} member={member} personalLogs={memberLogs} stage={stage} player={player} day={day} getPlan={getPlan} plan={todaysPlan} logs={weekLogs} completed={todaysPlan ? complete(todaysPlan.id) : false} onStart={() => todaysPlan && begin(todaysPlan.id)} onNavigate={setPage} onPlan={begin} mobilityHistory={mobilityHistory} onMobility={type => { setReturnWorkout(null); setMobilityType(type); setPage('Mobility') }}/>}
        {page === 'Workouts' && <WorkoutsPage view={prefs.workoutView} getPlan={getPlan} stage={stage} onSettings={() => setPage('Settings')} day={day} onStart={begin} complete={complete} onExerciseOpen={setDemoExercise}/>}
        {page === 'Reports' && <ReportsPage member={member} avatarId={prefs.avatarId} logs={memberLogs} cloud={!!cloudIdentity}/>}
        {page === 'Library' && <ExerciseLibraryPage prefs={prefs} logs={memberLogs} onSave={savePreferences} onOpen={setDemoExercise} cloud={!!cloudIdentity}/>}
        {page === 'Mobility' && <MobilityPage key={mobilityType} initialType={mobilityType} prefs={prefs} logs={memberLogs} history={mobilityHistory} onComplete={completeMobility} onOpen={openMobilityGuide} onSavePreferences={savePreferences} onReturn={returnWorkout ? () => { const id = returnWorkout; setReturnWorkout(null); setPage('Workouts'); begin(id) } : undefined}/>}
        {page === 'Achievements' && <AchievementsPage progress={player}/>}
        {page === 'Progress' && <><ProgressBenchmarks key={memberId} cloud={!!cloudIdentity} member={memberId} mobility={mobilityHistory}/><ProgressPage member={member} logs={memberLogs} recommendation={recommendation} player={player} onAchievements={() => setPage('Achievements')}/></>}
        {page === 'Calendar' && <CalendarPage getPlan={getPlan} day={day} onStart={begin} complete={complete}/>}
        {page === 'Settings' && <><SettingsPage member={member} onSaveName={saveName} logs={memberLogs} reminderEnabled={reminderEnabled} reminderTime={reminderTime} onReminderEnabled={async (enabled) => { if (enabled && 'Notification' in window && Notification.permission === 'default') await Notification.requestPermission(); setReminderEnabled(enabled); localStorage.setItem('fitogether-bedtime-reminder', enabled ? 'on' : 'off') }} onReminderTime={(time) => { setReminderTime(time); localStorage.setItem('fitogether-bedtime-time', time) }} appearance={<AppearanceSettings key={'appearance' + memberId + JSON.stringify(prefs)} value={prefs} editable={profileReady && (!cloudIdentity || cloudIdentity.memberKey === memberId)} onSave={async value => { await savePreferences(value); setNotice('Appearance saved.'); window.setTimeout(() => setNotice(''), 3200) }}/>}/><TrainingSettings key={memberId + JSON.stringify(prefs) + String(profiles[memberId]?.age)} name={member.name} value={prefs} age={profiles[memberId]?.age ?? null} editable={profileReady && (!cloudIdentity || cloudIdentity.memberKey === memberId)} onSave={saveTrainingProfile} stage={stage}/>
          {cloudIdentity && <section className="settings-section account-actions"><h2>Account</h2><button className="secondary-button" onClick={() => void signOut()}>Sign out</button></section>}</>}
      </div>
      <div className="mobile-nav">{nav.slice(0, 5).map(({ label, icon: Icon }) => <button key={label} className={page === label ? 'active' : ''} onClick={() => setPage(label)}><Icon size={19}/><span>{label}</span></button>)}</div>
    </main>
    {showSetup && profileReady && <div className="modal-backdrop setup-backdrop" role="presentation"><section className="setup-dialog" role="dialog" aria-modal="true" aria-label="Training setup checklist">
      <button className="icon-button setup-close" onClick={() => setShowSetup(false)} aria-label="Close setup"><X size={18}/></button>
      <TrainingSettings key={memberId + JSON.stringify(prefs) + String(profiles[memberId]?.age)} name={member.name} value={prefs} age={profiles[memberId]?.age ?? null} editable={!cloudIdentity || cloudIdentity.memberKey === memberId} onSave={saveTrainingProfile} stage={stage} setup/>
      <button className="auth-switch" onClick={() => setShowSetup(false)}>Do this later</button>
    </section></div>}
    {activePlan && <WorkoutSession plan={activePlan} member={member} checked={checked} setChecked={setChecked} rpe={rpe} setRpe={setRpe} discomfort={discomfort} setDiscomfort={setDiscomfort} onClose={() => setSessionPlan(null)} onFinish={saveLog} onExerciseOpen={setDemoExercise} prefs={prefs} stage={stage} onSwap={swapExercise} performance={performance} onPerformance={logPerformance} history={memberLogs} onSavePreferences={savePreferences} onSkip={skipExercise} onMobility={type => { setReturnWorkout(type === 'morning' ? activePlan.id : null); setSessionPlan(null); setMobilityType(type); setPage('Mobility') }}/>}
    {demoExercise && <MovementGuide exercise={demoExercise} onClose={() => setDemoExercise(null)}/>}
    {notice && <div className="toast" role="status">{notice.startsWith('Quest complete') ? <Sparkles size={17}/> : <Check size={17}/ >}{notice}<button onClick={() => setNotice('')} aria-label="Dismiss"><X size={15}/></button></div>}
  </div>
}

function startOfWeek(date: Date) { return weekStart(date) }
function SectionTitle({ overline, title, action }: { overline?: string; title: string; action?: React.ReactNode }) { return <div className="section-title"> <div>{overline && <div className="eyebrow">{overline}</div>}<h2>{title}</h2></div>{action}</div> }
function TodayPage({ preferences, onChooseAvatar, member, personalLogs, stage, player, day, getPlan, plan, logs, completed, onStart, onNavigate, onPlan, mobilityHistory, onMobility }: { mobilityHistory: MobilityLog[]; onMobility: (type: MobilityType) => void; preferences: Partial<Record<MemberId, TrainingPreferences>>; onChooseAvatar: () => void; member: FamilyMember; personalLogs: WorkoutLog[]; stage: number; player: ReturnType<typeof gameProgress>; day: number; getPlan: (day: number) => WorkoutPlan; plan?: WorkoutPlan; logs: WorkoutLog[]; completed: boolean; onStart: () => void; onNavigate: (page: Page) => void; onPlan: (id: string) => void }) {
  const week = [1, 2, 3, 4, 5, 6, 0]
  return <>
    <div className="welcome-row game-welcome"><div><div className="eyebrow">PLAYER HUB</div><h1>Training hub<span>.</span></h1><p className="lead">Welcome back, {member.name}. Your next quest is ready.</p></div><button className="text-link" onClick={() => onNavigate('Reports')}>Friends & reports <ArrowRight size={16}/></button></div>
    <div className="mobile-daily-links" aria-label="Daily shortcuts">
      <button onClick={() => onMobility('morning')}>Morning Reset</button>
      <button onClick={() => onMobility('evening')}>Evening Unwind</button>
    </div>
    <QuestHero avatarId={preferences[member.id]?.avatarId ?? null} onChooseAvatar={onChooseAvatar} plan={plan} stage={stage} completed={completed} reward={plan ? availableQuestXp(plan.id, personalLogs.filter(l => l.memberId === member.id)) : 0} onStart={onStart} onProgress={() => onNavigate('Progress')}/>
    <section className="daily-mobility" aria-label="Daily mobility">
      {(['morning','evening'] as const).map(type => <button key={type} className="next-card" onClick={() => onMobility(type)}>
        <span className="eyebrow">{type === 'morning' ? 'DYNAMIC MOBILITY' : 'STATIC FLEXIBILITY'}</span>
        <strong>{type === 'morning' ? 'Morning Reset' : 'Evening Unwind'}</strong>
        <span>{mobilityHistory.some(h => h.type === type && h.day === localDay()) ? 'Completed today' : type === 'morning' ? '8–12 minutes' : '10–15 minutes'} · Open session</span>
      </button>)}
    </section>
    <p className="daily-status" role="status">Today: {Number(personalLogs.some(l => localDay(new Date(l.completedAt)) === localDay())) + (['morning','evening'] as const).filter(type => mobilityHistory.some(h => h.type === type && h.day === localDay())).length} of 3 activities completed</p>
    <PlayerPanel avatarId={preferences[member.id]?.avatarId} progress={player} weeklyCount={logs.length} weeklyGoal={member.weeklyGoal} onAchievements={() => onNavigate('Achievements')}/>
    <section className="week-section"><SectionTitle overline="THE WEEK AHEAD" title="Your rhythm" action={<button className="text-link" onClick={() => onNavigate('Calendar')}>See calendar <ArrowRight size={16}/></button>}/><div className="week-row">{week.map((weekdayIndex, offset) => { const date = weekStart(new Date()); date.setDate(date.getDate() + offset); const p = getPlan(weekdayIndex); const isToday = weekdayIndex === day; return <button key={`${weekdayIndex}-${offset}`} className={`day-cell ${isToday ? 'current' : ''} ${p ? '' : 'rest'}`} onClick={() => p ? onPlan(p.id) : onNavigate('Calendar')}><span className="day-name">{weekday[weekdayIndex]}</span><span className="day-number">{date.getDate()}</span><span className={`day-dot ${p ? p.kind : 'rest-dot'}`}>{p ? <span/> : '·'}</span><span className="day-type">{p ? p.kind === 'strength' ? 'Strength' : p.kind === 'balance' ? 'Balance' : p.kind === 'cardio' ? 'Move' : 'Mobility' : 'Rest'}</span><span className="day-state">{isToday ? completed ? 'DONE' : 'TODAY' : completeInWeek(logs, p?.id) ? 'DONE' : ''}</span></button> })}</div></section>
    <AchievementPreview progress={player} onOpen={() => onNavigate('Achievements')}/>
    <section className="lower-grid"><div className="next-card"><div className="section-title compact"><div><div className="eyebrow">UP NEXT</div><h2>{getPlan((day + 1) % 7)?.title ?? 'Recovery day'}</h2></div><span className="next-date">{weekday[(day + 1) % 7]}</span></div><p>{getPlan((day + 1) % 7)?.focus ?? 'Rest and reset'}</p><button className="subtle-link" onClick={() => onNavigate('Workouts')}>View your workouts <ArrowRight size={15}/></button></div><div className="family-peek"><div className="section-title compact"><div><div className="eyebrow">PLAYER NETWORK</div><h2>Friends & reports</h2></div><button className="icon-button" onClick={() => onNavigate('Reports')} aria-label="Open reports"><ArrowRight size={17}/></button></div><p>See your friends’ streaks and progress, or connect with a new friend.</p><button className="subtle-link" onClick={() => onNavigate('Reports')}>View reports <ArrowRight size={15}/></button></div></section>
    <div className="safety-note"><Heart size={15}/><span>Move at a pace that feels right. Stop if you feel sharp pain, dizziness, or unusual discomfort.</span><button onClick={() => onNavigate('Settings')}>Safety notes</button></div>
  </>
}
function completeInWeek(logs: WorkoutLog[], id?: string) { return !!id && logs.some((log) => log.workoutId === id) }

function WorkoutsPage({ getPlan, stage, onSettings, day, onStart, complete, onExerciseOpen, view }: {
  getPlan: (day: number) => WorkoutPlan; stage: number; onSettings: () => void; day: number
  onStart: (id: string) => void; complete: (id: string) => boolean; onExerciseOpen: (exercise: Exercise) => void; view: 'cards' | 'list'
}) {
  const [expanded, setExpanded] = useState<number | null>(null)
  return <>
    <div className="welcome-row"><div><div className="eyebrow">QUEST BOARD</div><h1>Weekly quests<span>.</span></h1><p className="lead">Choose a session and follow its movement guides.</p></div><span className="phase-pill">STAGE {stage + 1} <span>·</span> TRAINING</span></div>
    <div className="program-banner"><div><span className="program-label">TRAINING PATH</span><h2>Build your foundation</h2><p>Strength, mobility and conditioning adapt to your settings and logged effort.</p></div>
      <div className="phase-progress"><span>PROGRAM PROGRESS</span><div className="phase-track"><i style={{ width: `${(stage + 1) * 25}%` }}/></div><small>Stage {stage + 1} of 4</small><button className="text-link" onClick={onSettings}>Edit training settings <ArrowRight size={15}/></button></div></div>
    <SectionTitle overline="THIS WEEK" title="Quest schedule" action={<button className="text-link" onClick={onSettings}>Change view <ArrowRight size={15}/></button>}/>
    <p className="workout-demo-tip">Open movements to preview their demonstrations.</p>
    <div className="workout-list">{[1, 2, 3, 4, 5, 6, 0].map(index => {
      const plan = getPlan(index)
      return <div key={index} className="workout-group">
        <div className={`workout-row ${index === day ? 'is-today' : ''}`}>
          <div className="workout-day"><span>{weekday[index]}</span><small>{index === day ? 'TODAY' : ''}</small></div>
          <Illustration compact exercise={plan.exercises[0] ?? allExercises[0]!} onOpen={onExerciseOpen}/>
          <div className="workout-info"><h3>{plan.title}</h3><p>{plan.focus}</p>
            <button className="movement-expand" aria-expanded={expanded === index} onClick={() => setExpanded(expanded === index ? null : index)}>{expanded === index ? 'Hide movements' : `View ${plan.exercises.length} movements`} <ChevronDown size={14}/></button></div>
          <div className="workout-time"><Clock3 size={14}/>{plan.duration} min</div>
          <button className={`workout-action ${complete(plan.id) ? 'finished' : ''}`} disabled={complete(plan.id)} onClick={() => onStart(plan.id)}>{complete(plan.id) ? <><Check size={16}/>Done</> : <><Play size={14}/>Start</>}</button>
        </div>
        {expanded === index && <div className="movement-preview"><MovementOverview exercises={plan.exercises} view={view} onSelect={i => { const exercise = plan.exercises[i]; if (exercise) onExerciseOpen(exercise) }}/></div>}
      </div>
    })}</div>
    <div className="progression-callout"><Sparkles size={20}/><div><strong>How your plan grows</strong><p>Controlled, comfortable movements and manageable effort guide small increases. Discomfort holds or reduces the stage.</p></div><button className="text-link" onClick={() => document.getElementById('progression-details')?.scrollIntoView({ behavior: 'smooth' })}>Learn more <ArrowRight size={15}/></button></div>
    <div id="progression-details" className="progression-detail"><h3>Steady progress, not pressure.</h3><p>Log effort after each session. Log control and comfort on two distinct strength days at 6/10 effort or easier before the stage increases. Individual movements also need their own readiness records. You can repeat a week, take an easier variation, or rest whenever you need.</p></div>
  </>
}

function ProgressPage({ member, logs, recommendation, player, onAchievements }: { member: FamilyMember; logs: WorkoutLog[]; recommendation: ReturnType<typeof recommendProgress>; player: ReturnType<typeof gameProgress>; onAchievements: () => void }) {
  const chartData = Array.from({ length: 8 }, (_, index) => { const date = new Date(); date.setDate(date.getDate() - (7 - index) * 7); const start = startOfWeek(date); return { week: `W${index + 1}`, sessions: logs.filter((log) => new Date(log.completedAt) >= start && new Date(log.completedAt) < new Date(start.getTime() + 7 * 86400000)).length } })
  return <><div className="welcome-row"><div><div className="eyebrow">YOUR JOURNEY</div><h1>Look how far you’ve come<span>.</span></h1><p className="lead">Your training history and player milestones.</p></div><span className="phase-pill">LEVEL {player.level}</span></div><PlayerPanel progress={player} weeklyCount={logs.filter(l => new Date(l.completedAt) >= weekStart(new Date())).length} weeklyGoal={member.weeklyGoal} onAchievements={onAchievements}/><div className="progress-overview"><div className="progress-chart-card"><div className="chart-head"><div><div className="eyebrow">QUEST HISTORY · LAST 8 WEEKS</div><h2>Your rhythm</h2></div><span className="chart-unit">sessions / week</span></div><div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><AreaChart data={chartData} margin={{ top: 10, right: 4, left: -26, bottom: 0 }}><defs><linearGradient id="sessions" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#a78bfa" stopOpacity={0.22}/><stop offset="90%" stopColor="#a78bfa" stopOpacity={0.01}/></linearGradient></defs><XAxis dataKey="week" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#92938c' }}/><YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#92938c' }}/><Tooltip contentStyle={{ border: '1px solid #e4e4db', borderRadius: 10, boxShadow: 'none' }}/><Area type="monotone" dataKey="sessions" stroke="#a78bfa" strokeWidth={2.5} fill="url(#sessions)"/></AreaChart></ResponsiveContainer></div></div><div className="recommendation-card"><span className={`recommendation-icon ${recommendation.safe ? 'safe' : ''}`}><Sparkles size={19}/></span><div className="eyebrow">NEXT SMALL STEP</div><h2>{recommendation.label}</h2><p>{recommendation.detail}</p><span className="no-score">Your program adapts to your actual sessions.</span></div></div><div className="progress-facts"><div className="progress-fact"><span className="eyebrow">PERSONAL RECORDS</span><h3>{logs.length ? `${logs.length} sessions logged` : 'Your first session awaits'}</h3><p>Every completed workout adds to your own history.</p></div><div className="progress-fact"><span className="eyebrow">RECENT ACTIVITY</span><h3>{logs.length ? new Date(logs[logs.length - 1]!.completedAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric' }) : 'Nothing logged yet'}</h3><p>{logs.length ? 'Keep building your baseline at a comfortable pace.' : 'Complete a workout to start your progress timeline.'}</p></div><div className="progress-fact"><span className="eyebrow">NEXT CHECK-IN</span><h3>In 4 weeks</h3><p>Repeat a simple baseline check when you feel ready.</p></div></div><div className="progress-history"><SectionTitle overline="YOUR HISTORY" title="Recent sessions"/>{logs.length ? [...logs].reverse().slice(0, 6).map((log) => <div className="history-row" key={log.id}><span className="history-check"><Check size={15}/></span><span className="history-title">{log.workoutId.startsWith('training-') ? `Training · ${fullDay[Number(log.workoutId.split('-').slice(-1)[0])] ?? 'Session'}` : log.workoutId.split('-').join(' ')}</span><span className="history-date">{new Date(log.completedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span><span className="history-effort">Effort {log.rpe ?? '—'}/10</span>{log.discomfort && <span className="discomfort-flag">Discomfort noted</span>}</div>) : <div className="empty-inline">Your completed sessions will appear here.</div>}</div>{logs.some(log => log.exerciseIds?.length || log.performance?.length) && <section className="performance-history">
    <SectionTitle overline="MOVEMENT LOG" title="Movements and loads"/>
    {[...logs].reverse().filter(log => log.exerciseIds?.length || log.performance?.length).slice(0, 6).map(log => {
      const ids = log.exerciseIds?.length ? log.exerciseIds : (log.performance ?? []).map(e => e.exerciseId)
      return <details key={log.id}><summary>{new Date(log.completedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} · {ids.length} movements</summary>
        {ids.map(id => {
          const entry = log.performance?.find(e => e.exerciseId === id)
          return <p key={id}><strong>{allExercises.find(e => e.id === id)?.name ?? id}</strong>{entry?.sets !== undefined ? ` · ${entry.sets} sets` : ''}{entry?.amount !== undefined ? ` · ${entry.amount} ${entry.unit}` : ''}{entry?.weight !== undefined ? ` · ${entry.weight} ${entry.weightUnit}` : ''}</p>
        })}
      </details>
    })}
  </section>}<div className="baseline-note"><MoveUpRight size={17}/><span>We don’t combine strength, mobility, and consistency into one health score. Each kind of progress deserves its own measure.</span></div></>
}

function CalendarPage({ getPlan, day, onStart, complete }: { getPlan: (day: number) => WorkoutPlan; day: number; onStart: (id: string) => void; complete: (id: string) => boolean }) {
  const first = new Date(); first.setDate(1); const offset = first.getDay(); const daysInMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  return <><div className="welcome-row"><div><div className="eyebrow">MAKE SPACE TO MOVE</div><h1>Your calendar<span>.</span></h1><p className="lead">A flexible plan, not a test you have to pass.</p></div><div className="month-title">{new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</div></div><div className="calendar-layout"><section className="month-card"><div className="month-grid">{weekday.map((d) => <span className="weekday-label" key={d}>{d}</span>)}{Array.from({ length: offset }, (_, i) => <span key={`blank-${i}`} />)}{Array.from({ length: daysInMonth }, (_, i) => { const date = i + 1; const selected = date === new Date().getDate(); const weekDay = new Date(new Date().getFullYear(), new Date().getMonth(), date).getDay(); const plan = getPlan(weekDay); return <div key={date} className={`month-day ${selected ? 'selected' : ''}`}><span>{date}</span>{plan && <i className={plan.kind}/>}</div>})}</div><div className="calendar-legend"><span><i className="strength"/>Strength</span><span><i className="mobility"/>Movement</span><span><i className="rest-dot"/>Recovery</span></div></section><section className="agenda-card"><div className="eyebrow">THIS WEEK</div><h2>Coming up</h2>{Array.from({ length: 7 - (day + 6) % 7 }, (_, i) => (day + i) % 7).map((weekdayIndex) => { const plan = getPlan(weekdayIndex); return <div className="agenda-row" key={weekdayIndex}><span className="agenda-day">{weekday[weekdayIndex]}</span><span className={`agenda-mark ${plan?.kind ?? 'rest-dot'}`}/><div className="agenda-info"><strong>{plan?.title ?? 'Recovery day'}</strong><small>{plan ? `${plan.duration} min · ${plan.focus}` : 'Rest and reset'}</small></div>{plan && complete(plan.id) ? <Check className="agenda-done" size={16}/> : plan && <button className="agenda-play" onClick={() => onStart(plan.id)} aria-label={`Start ${plan.title}`}><Play size={13}/></button>}</div>})}</section></div><div className="calendar-flex-note"><Footprints size={18}/><span>Missed a session? Pick up with the next planned workout. There’s no need to stack sessions or catch up.</span></div></>
}

function ProfileName({ member, onSave }: { member: FamilyMember; onSave: (name: string) => Promise<void> }) {
  const [name, setName] = useState(member.name)
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const save = async () => {
    setBusy(true); setStatus('')
    try { await onSave(name); setStatus('Profile name saved.') }
    catch (err) { setStatus(err instanceof Error ? err.message : 'Could not save name.') }
    finally { setBusy(false) }
  }
  return <section className="settings-section profile-name-settings">
    <div className="eyebrow">INDIVIDUAL PROFILE</div><h2>Your player name</h2>
    <p>This name appears on your friends’ reports.</p>
    <form className="friend-accept" onSubmit={e => { e.preventDefault(); void save() }}>
      <label>Display name<input value={name} onChange={e => { setName(e.target.value); setStatus('') }} maxLength={80} required/></label>
      <button className="primary-button" disabled={busy || !name.trim() || name.trim() === member.name}>{busy ? 'Saving…' : 'Save name'}</button>
    </form>
    {status && <p role="status">{status}</p>}
  </section>
}
function SettingsPage({ appearance, member, onSaveName, logs, reminderEnabled, reminderTime, onReminderEnabled, onReminderTime }: {
  appearance: React.ReactNode; member: FamilyMember; onSaveName: (name: string) => Promise<void>; logs: WorkoutLog[]
  reminderEnabled: boolean; reminderTime: string; onReminderEnabled: (enabled: boolean) => void; onReminderTime: (time: string) => void
}) {
  return <>
    <div className="welcome-row"><div><div className="eyebrow">YOUR PLAYER SPACE</div><h1>Settings & profile<span>.</span></h1><p className="lead">Customize your own training journey.</p></div></div>
    <ProfileName key={member.id + member.name} member={member} onSave={onSaveName}/>
    {appearance}
    <section className="settings-section reminder-section"><div><div className="eyebrow">DAILY WIND-DOWN</div><h2>Bedtime stretch reminder</h2><p>Choose a time for a gentle nudge. Fitogether can remind you while it’s open.</p>
      <label className="reminder-control"><input type="checkbox" checked={reminderEnabled} onChange={event => onReminderEnabled(event.target.checked)}/> Turn on daily reminder</label>
      <label className="reminder-time">Reminder time <input type="time" value={reminderTime} onChange={event => onReminderTime(event.target.value)} disabled={!reminderEnabled}/></label>
    </div><span className="local-badge">THIS DEVICE</span></section>
    <div className="settings-section data-section"><div><div className="eyebrow">WORKOUT HISTORY</div><h2>{logs.length} personal sessions recorded</h2><p>Friends see progress summaries in Reports. Your detailed history stays private.</p></div></div>
    <div className="safety-note"><Heart size={15}/><span>Stop and seek qualified guidance for sharp pain, swelling, instability, dizziness, or other concerning symptoms.</span></div>
  </>
}

export default App
