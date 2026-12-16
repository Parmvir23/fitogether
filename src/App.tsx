import { useEffect, useMemo, useState } from 'react'
import { Activity, ArrowDownRight, ArrowRight, CalendarDays, Check, ChevronDown, CircleHelp, Clock3, Dumbbell, Footprints, Heart, House, Library, Menu, MoveUpRight, Play, Plus, ShieldCheck, Sparkles, Users, X, Moon, Sun } from 'lucide-react'
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { members, planFor, plans, recommendProgress, type Exercise, type FamilyMember, type MemberId, type WorkoutLog } from './domain'
import { supabase } from './lib/supabase'
import { exerciseDemo } from './exerciseMedia'

type Page = 'Today' | 'Workouts' | 'Family' | 'Library' | 'Progress' | 'Calendar' | 'Settings'
const nav: { label: Page; icon: typeof House }[] = [
  { label: 'Today', icon: House }, { label: 'Workouts', icon: Dumbbell }, { label: 'Family', icon: Users },
  { label: 'Library', icon: Library }, { label: 'Progress', icon: Activity }, { label: 'Calendar', icon: CalendarDays }, { label: 'Settings', icon: CircleHelp },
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
const allExercises = Array.from(new Map(plans.flatMap((plan) => plan.exercises).map((exercise) => [exercise.id, exercise])).values())

function Illustration({ exercise, compact = false, onOpen }: { exercise: Exercise; compact?: boolean; onOpen: (exercise: Exercise) => void }) {
  const demo = exerciseDemo(exercise)
  const singleImage = demo.start === demo.end
  return <button type="button" className={`exercise-art ${compact ? 'small' : ''}`} aria-label={`Open demonstration for ${exercise.name}`} onClick={() => onOpen(exercise)}>
    <span className={`exercise-art-frames ${compact || singleImage ? 'single-frame' : ''}`}><img src={demo.start} alt="" loading="lazy"/>{!compact && !singleImage && <img src={demo.end} alt="" loading="lazy"/>}</span>
    <span className="exercise-art-hint">View movement</span>
  </button>
}

export interface CloudIdentity { familyId: string; memberKey: string }

function App({ cloudIdentity }: { cloudIdentity?: CloudIdentity }) {
  const [page, setPage] = useState<Page>('Today')
  const [memberId, setMemberId] = useState<MemberId>(() => {
    if (cloudIdentity && members.some((member) => member.id === cloudIdentity.memberKey)) return cloudIdentity.memberKey as MemberId
    try { const id = localStorage.getItem('fitogether-member'); return members.find((m) => m.id === id)?.id ?? 'you' } catch { return 'you' }
  })
  const [logs, setLogs] = useState<WorkoutLog[]>(() => {
  try { const raw: unknown = JSON.parse(localStorage.getItem('fitogether-logs') ?? '[]'); return Array.isArray(raw) ? raw.filter((x): x is WorkoutLog => typeof x === 'object' && x !== null && 'memberId' in x && members.some((m) => m.id === x.memberId) && 'id' in x && typeof x.id === 'string' && 'completedAt' in x && typeof x.completedAt === 'string') : [] } catch { return [] }
  })
  const [session, setSession] = useState(false)
  const [selectedWorkout, setSelectedWorkout] = useState<string | null>(null)
  const [demoExercise, setDemoExercise] = useState<Exercise | null>(null)
  const [checked, setChecked] = useState<string[]>([])
  const [discomfort, setDiscomfort] = useState(false)
  const [rpe, setRpe] = useState(5)
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState('All')
  const [mobileMenu, setMobileMenu] = useState(false)
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try { return localStorage.getItem('fitogether-theme') === 'dark' ? 'dark' : 'light' } catch { return 'light' }
  })
  const [notice, setNotice] = useState('')
  const [reminderEnabled, setReminderEnabled] = useState(() => localStorage.getItem('fitogether-bedtime-reminder') === 'on')
  const [reminderTime, setReminderTime] = useState(() => localStorage.getItem('fitogether-bedtime-time') ?? '21:00')
  useEffect(() => {
    if (!cloudIdentity || !supabase) return
    let active = true
    void supabase.from('workout_logs').select('id, member_key, workout_id, completed_at, rpe, discomfort').eq('family_id', cloudIdentity.familyId).order('completed_at').then(({ data, error }) => {
      if (!active) return
      if (error) { setNotice(`Could not load family workouts: ${error.message}`); return }
      const loaded: WorkoutLog[] = (data ?? []).flatMap((row) => {
        if (!members.some((person) => person.id === row.member_key) || typeof row.id !== 'string' || typeof row.workout_id !== 'string' || typeof row.completed_at !== 'string') return []
        return [{ id: row.id, memberId: row.member_key as MemberId, workoutId: row.workout_id, completedAt: row.completed_at, rpe: row.rpe ?? undefined, discomfort: row.discomfort }]
      })
      setLogs(loaded)
    })
    return () => { active = false }
  }, [cloudIdentity])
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
  const member = members.find((item) => item.id === memberId) ?? members[0]!
  const today = new Date()
  const day = today.getDay()
  const todaysPlan = planFor(member, day)
  const activePlan = selectedWorkout ? Array.from({ length: 7 }, (_, i) => planFor(member, i)).find((p) => p?.id === selectedWorkout) ?? todaysPlan : todaysPlan
  const memberLogs = logs.filter((log) => log.memberId === member.id)
  const weekLogs = memberLogs.filter((log) => new Date(log.completedAt).getTime() >= startOfWeek(today).getTime())
  const streak = calcStreak(memberLogs)
  const recommendation = recommendProgress(logs, member.id)
  const changeMember = (id: MemberId) => { setMemberId(id); localStorage.setItem('fitogether-member', id); setSelectedWorkout(null) }
  const saveLog = async () => {
    if (!activePlan || checked.length < activePlan.exercises.length) return
    const completedAt = new Date().toISOString()
    if (cloudIdentity && supabase) {
      if (memberId !== cloudIdentity.memberKey) { setNotice('Switch to your own profile to log this workout.'); return }
      const { data, error } = await supabase.from('workout_logs').insert({ family_id: cloudIdentity.familyId, member_key: cloudIdentity.memberKey, workout_id: activePlan.id, completed_at: completedAt, rpe, discomfort }).select('id').single()
      if (error) { setNotice(`Workout could not be saved: ${error.message}`); return }
      const record: WorkoutLog = { id: data.id, memberId, workoutId: activePlan.id, completedAt, rpe, discomfort }
      setLogs((current) => [...current, record])
    } else {
      const record: WorkoutLog = { id: crypto.randomUUID(), memberId, workoutId: activePlan.id, completedAt, rpe, discomfort }
      const next = [...logs, record]; setLogs(next); localStorage.setItem('fitogether-logs', JSON.stringify(next))
    }
    setSession(false); setChecked([]); setSelectedWorkout(null); setNotice('Workout saved. Nice work showing up.'); window.setTimeout(() => setNotice(''), 3200)
  }
  const createInvite = async (key: MemberId) => {
    if (!supabase) throw new Error('Supabase is not configured')
    const { data, error } = await supabase.rpc('create_family_invite', { target_member_key: key })
    if (error) throw new Error(error.message)
    return data
  }
  const begin = (id?: string) => { if (id) setSelectedWorkout(id); setChecked([]); setDiscomfort(false); setRpe(5); setSession(true) }
  const complete = (id: string) => logs.some((log) => log.memberId === memberId && log.workoutId === id && new Date(log.completedAt).toDateString() === today.toDateString())

  const toggleTheme = () => setTheme((current) => { const next = current === 'light' ? 'dark' : 'light'; localStorage.setItem('fitogether-theme', next); return next })
  return <div className={`app-shell ${theme === 'dark' ? 'theme-dark' : ''}`}>
    <aside className={`sidebar ${mobileMenu ? 'open' : ''}`}>
      <div className="brand"><span className="brand-mark"><Activity size={20}/></span><span>fitogether<span className="brand-dot">.</span></span><button className="icon-button close-menu" onClick={() => setMobileMenu(false)} aria-label="Close menu"><X size={18}/></button></div>
      <div className="family-label">YOUR FAMILY</div>
      <div className="member-list">{members.map((person) => <button key={person.id} onClick={() => changeMember(person.id)} className={`member-item ${person.id === memberId ? 'selected' : ''}`}><span className="avatar" style={{ '--avatar': person.color } as React.CSSProperties}>{person.initials}</span><span className="member-name">{person.name}</span>{person.id === memberId && <span className="online-dot"/>}</button>)}</div>
      <div className="sidebar-divider"/>
      <nav className="main-nav" aria-label="Main navigation">{nav.map(({ label, icon: Icon }) => <button key={label} className={`nav-item ${page === label ? 'active' : ''}`} onClick={() => { setPage(label); setMobileMenu(false) }}><Icon size={18}/><span>{label}</span>{label === 'Today' && <span className="nav-marker"/>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="family-quote"><span className="quote-mark">“</span><p lang="pa">{dailyQuote.text}</p><p>{dailyQuote.meaning}</p><span>{dailyQuote.source}</span></div><button className="invite-button" onClick={() => setNotice('Use the Family page to create an invite code.')}><Plus size={16}/> Invite family</button><div className="sidebar-foot"><ShieldCheck size={14}/> Your family space</div></div>
    </aside>
    {mobileMenu && <button className="scrim" aria-label="Close navigation" onClick={() => setMobileMenu(false)}/>}
    <main className="main-area">
      <header className="topbar"><div className="topbar-left"><button className="icon-button mobile-menu-button" onClick={() => setMobileMenu(true)} aria-label="Open menu"><Menu size={20}/></button><span className="breadcrumbs">Family space <span>/</span> {page}</span></div><div className="topbar-right"><div className="today-date">{today.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}</div><button className="icon-button theme-toggle" onClick={toggleTheme} aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`} title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}>{theme === 'light' ? <Moon size={17}/> : <Sun size={17}/>}</button><button className="header-profile" onClick={() => setPage('Settings')} aria-label="Profile settings"><span className="avatar tiny" style={{ '--avatar': member.color } as React.CSSProperties}>{member.initials}</span><ChevronDown size={15}/></button></div></header>
      <div className="page-content">
        {page === 'Today' && <TodayPage member={member} day={day} plan={todaysPlan} logs={weekLogs} streak={streak} completed={todaysPlan ? complete(todaysPlan.id) : false} onStart={() => todaysPlan && begin(todaysPlan.id)} onNavigate={setPage} onPlan={begin}/>}
        {page === 'Workouts' && <WorkoutsPage member={member} day={day} onStart={begin} complete={complete} onExerciseOpen={setDemoExercise}/>}
        {page === 'Family' && <FamilyPage logs={logs} onSelect={(id) => { changeMember(id); setPage('Today') }} onInvite={cloudIdentity ? createInvite : undefined}/>}
        {page === 'Library' && <LibraryPage query={query} setQuery={setQuery} kind={kind} setKind={setKind} onExerciseOpen={setDemoExercise}/>}
        {page === 'Progress' && <ProgressPage member={member} logs={memberLogs} recommendation={recommendation}/>}
        {page === 'Calendar' && <CalendarPage member={member} day={day} onStart={begin} complete={complete}/>}
        {page === 'Settings' && <SettingsPage member={member} onSelect={changeMember} logs={logs} reminderEnabled={reminderEnabled} reminderTime={reminderTime} onReminderEnabled={async (enabled) => { if (enabled && 'Notification' in window && Notification.permission === 'default') await Notification.requestPermission(); setReminderEnabled(enabled); localStorage.setItem('fitogether-bedtime-reminder', enabled ? 'on' : 'off') }} onReminderTime={(time) => { setReminderTime(time); localStorage.setItem('fitogether-bedtime-time', time) }}/>}
      </div>
      <div className="mobile-nav">{nav.slice(0, 5).map(({ label, icon: Icon }) => <button key={label} className={page === label ? 'active' : ''} onClick={() => setPage(label)}><Icon size={19}/><span>{label}</span></button>)}</div>
    </main>
    {session && activePlan && <WorkoutModal plan={activePlan} member={member} checked={checked} setChecked={setChecked} rpe={rpe} setRpe={setRpe} discomfort={discomfort} setDiscomfort={setDiscomfort} onClose={() => setSession(false)} onFinish={saveLog} onExerciseOpen={setDemoExercise}/>}
    {demoExercise && <ExerciseDemoModal exercise={demoExercise} onClose={() => setDemoExercise(null)}/>}
    {notice && <div className="toast" role="status"><Check size={17}/>{notice}<button onClick={() => setNotice('')} aria-label="Dismiss"><X size={15}/></button></div>}
  </div>
}

function startOfWeek(date: Date) { const copy = new Date(date); copy.setHours(0,0,0,0); copy.setDate(copy.getDate() - copy.getDay()); return copy }
function calcStreak(logs: WorkoutLog[]) { const days = new Set(logs.map((log) => new Date(log.completedAt).toDateString())); let cursor = new Date(); cursor.setHours(0,0,0,0); if (!days.has(cursor.toDateString())) cursor.setDate(cursor.getDate() - 1); let count = 0; while (days.has(cursor.toDateString())) { count++; cursor.setDate(cursor.getDate() - 1) } return count }
function SectionTitle({ overline, title, action }: { overline?: string; title: string; action?: React.ReactNode }) { return <div className="section-title"> <div>{overline && <div className="eyebrow">{overline}</div>}<h2>{title}</h2></div>{action}</div> }
function TodayPage({ member, day, plan, logs, streak, completed, onStart, onNavigate, onPlan }: { member: FamilyMember; day: number; plan?: ReturnType<typeof planFor>; logs: WorkoutLog[]; streak: number; completed: boolean; onStart: () => void; onNavigate: (page: Page) => void; onPlan: (id: string) => void }) {
  const week = Array.from({ length: 7 }, (_, index) => (day - todayWeekday() + index + 7) % 7)
  return <>
    <div className="welcome-row"><div><div className="eyebrow">{`YOUR ${fullDay[day]!.toUpperCase()}, MADE SIMPLE`}</div><h1>Good morning, {member.relation === 'You' ? 'Parm' : member.name}<span>.</span></h1><p className="lead">A little stronger every week. Your next step is ready.</p></div><button className="text-link" onClick={() => onNavigate('Family')}>Family overview <ArrowRight size={16}/></button></div>
    <div className="hero-panel"><div className="hero-copy"><div className="hero-kicker"><span className="live-dot"/> YOUR PLAN FOR TODAY</div><h2>{plan?.title ?? 'A day to recover'}</h2><p>{plan?.focus ?? 'Take a gentle walk or rest; consistency includes recovery.'}</p><div className="hero-meta"><span><Clock3 size={16}/>{plan?.duration ?? 15} min</span><span><Dumbbell size={16}/>{plan?.exercises.length ?? 3} movements</span><span className="level-tag">{member.level}</span></div><button className={`primary-button ${completed ? 'done' : ''}`} onClick={completed ? () => onNavigate('Progress') : onStart}>{completed ? <><Check size={17}/> Workout complete</> : <><Play size={16} fill="currentColor"/> Start today's workout</>}</button></div><div className="hero-art"><div className="sun-disc"/><svg viewBox="0 0 310 260" role="img" aria-label="Illustration of a person stretching outdoors"><path className="hero-ground" d="M26 227c62-18 165-19 261 1"/><path className="hero-shadow" d="M86 220c34-17 83-17 125 0-42 10-94 12-125 0"/><circle className="hero-head" cx="171" cy="70" r="19"/><path className="hero-body" d="M166 92c-19 20-28 46-23 72l22 28 22-42-9-51z"/><path className="hero-limb" d="m148 122-48-16-37 15M150 133l43 1 35-30M164 190l-35 31-30 2M184 151l21 39 37 17"/><path className="hero-accent" d="M169 94c-16 18-25 43-25 67M55 215l18-31M235 220l19-40M38 223l6-13"/></svg><div className="art-caption">STRONGER, TOGETHER</div></div></div>
    <div className="stats-strip"><div className="stat"><span className="stat-label">THIS WEEK</span><div className="stat-value">{logs.length}<small> / {member.weeklyGoal}</small></div><span className="stat-foot">workouts completed</span></div><div className="stat"><span className="stat-label">CONSISTENCY</span><div className="stat-value">{Math.min(100, Math.round(logs.length / member.weeklyGoal * 100))}<small>%</small></div><span className="stat-foot">of your weekly goal</span></div><div className="stat"><span className="stat-label">CURRENT STREAK</span><div className="stat-value">{streak}<small> {streak === 1 ? 'day' : 'days'}</small></div><span className="stat-foot">keep your rhythm</span></div><div className="stat stat-milestone"><span className="stat-label">YOUR FOCUS</span><div className="focus-value"><span className="focus-dot"/>{member.focus.split(' · ').slice(0, 2).join(' + ')}</div><span className="stat-foot">one steady step at a time</span></div></div>
    <section className="week-section"><SectionTitle overline="THE WEEK AHEAD" title="Your rhythm" action={<button className="text-link" onClick={() => onNavigate('Calendar')}>See calendar <ArrowRight size={16}/></button>}/><div className="week-row">{week.map((weekdayIndex, offset) => { const date = new Date(); date.setDate(date.getDate() - date.getDay() + weekdayIndex); const p = planFor(member, weekdayIndex); const isToday = weekdayIndex === day; return <button key={`${weekdayIndex}-${offset}`} className={`day-cell ${isToday ? 'current' : ''} ${p ? '' : 'rest'}`} onClick={() => p ? onPlan(p.id) : onNavigate('Calendar')}><span className="day-name">{weekday[weekdayIndex]}</span><span className="day-number">{date.getDate()}</span><span className={`day-dot ${p ? p.kind : 'rest-dot'}`}>{p ? <span/> : '·'}</span><span className="day-type">{p ? p.kind === 'strength' ? 'Strength' : p.kind === 'balance' ? 'Balance' : p.kind === 'cardio' ? 'Move' : 'Mobility' : 'Rest'}</span><span className="day-state">{isToday ? completed ? 'DONE' : 'TODAY' : completeInWeek(logs, p?.id) ? 'DONE' : ''}</span></button> })}</div></section>
    <section className="lower-grid"><div className="next-card"><div className="section-title compact"><div><div className="eyebrow">UP NEXT</div><h2>{planFor(member, (day + 1) % 7)?.title ?? 'Recovery day'}</h2></div><span className="next-date">{weekday[(day + 1) % 7]}</span></div><p>{planFor(member, (day + 1) % 7)?.focus ?? 'Rest and reset'}</p><button className="subtle-link" onClick={() => onNavigate('Workouts')}>View your workouts <ArrowRight size={15}/></button></div><div className="family-peek"><div className="section-title compact"><div><div className="eyebrow">YOUR PEOPLE</div><h2>Every step counts</h2></div><button className="icon-button" onClick={() => onNavigate('Family')} aria-label="Family overview"><ArrowRight size={17}/></button></div><div className="family-avatars">{members.map((person) => <button key={person.id} className="family-person" onClick={() => onNavigate('Family')}><span className="avatar" style={{ '--avatar': person.color } as React.CSSProperties}>{person.initials}</span><span>{person.name}</span><small>{logs.filter((log) => log.memberId === person.id).length} sessions</small></button>)}</div></div></section>
    <div className="safety-note"><Heart size={15}/><span>Move at a pace that feels right. Stop if you feel sharp pain, dizziness, or unusual discomfort.</span><button onClick={() => onNavigate('Settings')}>Safety notes</button></div>
  </>
}
function todayWeekday() { return new Date().getDay() }
function completeInWeek(logs: WorkoutLog[], id?: string) { return !!id && logs.some((log) => log.workoutId === id) }

function WorkoutsPage({ member, day, onStart, complete, onExerciseOpen }: { member: FamilyMember; day: number; onStart: (id: string) => void; complete: (id: string) => boolean; onExerciseOpen: (exercise: Exercise) => void }) {
  return <><div className="welcome-row"><div><div className="eyebrow">YOUR PROGRAM</div><h1>Training, at your pace<span>.</span></h1><p className="lead">A plan to build strength that carries into everyday life.</p></div><span className="phase-pill">WEEK 1 <span>·</span> FOUNDATION</span></div><div className="program-banner"><div><span className="program-label">CURRENT PHASE</span><h2>Build a steady base</h2><p>Get comfortable with the movements. Progress comes from consistent, pain-free practice.</p></div><div className="phase-progress"><span>PROGRAM PROGRESS</span><div className="phase-track"><i/></div><small>Week 1 of 4 · Foundation</small></div></div><SectionTitle overline="THIS WEEK" title="Your sessions"/><p className="workout-demo-tip">Tap a movement preview to see it larger with step-by-step cues.</p><div className="workout-list">{Array.from({ length: 7 }, (_, i) => i).map((weekdayIndex) => { const plan = planFor(member, weekdayIndex); return <div key={weekdayIndex} className={`workout-row ${weekdayIndex === day ? 'is-today' : ''}`}><div className="workout-day"><span>{weekday[weekdayIndex]}</span><small>{weekdayIndex === day ? 'TODAY' : ''}</small></div>{plan ? <><Illustration compact exercise={plan.exercises[0] ?? allExercises[0]!} onOpen={onExerciseOpen}/><div className="workout-info"><h3>{plan.title}</h3><p>{plan.focus}</p></div><div className="workout-time"><Clock3 size={14}/>{plan.duration} min</div><button className={`workout-action ${complete(plan.id) ? 'finished' : ''}`} onClick={() => !complete(plan.id) && onStart(plan.id)}>{complete(plan.id) ? <><Check size={16}/>Done</> : <><Play size={14}/>Start</>}</button></> : <div className="rest-description">Rest & reset <span>Recovery is part of the plan</span></div>}</div> })}</div><div className="progression-callout"><Sparkles size={20}/><div><strong>How your plan grows</strong><p>We’ll suggest one small change after three comfortable sessions. Pain or discomfort means we hold steady.</p></div><button className="text-link" onClick={() => document.getElementById('progression-details')?.scrollIntoView({ behavior: 'smooth' })}>Learn more <ArrowRight size={15}/></button></div><div id="progression-details" className="progression-detail"><h3>Steady progress, not pressure.</h3><p>Finish a workout with a comfortable effort rating to build your history. If you report discomfort, the recommendation pauses. You can repeat a week, take an easier variation, or rest whenever you need.</p></div></>
}

function FamilyPage({ logs, onSelect, onInvite }: { logs: WorkoutLog[]; onSelect: (id: MemberId) => void; onInvite?: (id: MemberId) => Promise<string> }) {
  const [showInvite, setShowInvite] = useState(false)
  const [target, setTarget] = useState<MemberId>('wife')
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const createInvite = async () => {
    if (!onInvite) return
    setBusy(true); setError('')
    try { setCode(await onInvite(target)) } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not create invitation') }
    setBusy(false)
  }
  const copyCode = async () => {
    try { await navigator.clipboard.writeText(code) } catch { /* The code remains selectable for manual copy. */ }
  }
  return <><div className="welcome-row"><div><div className="eyebrow">THE WHOLE CREW</div><h1>Better, together<span>.</span></h1><p className="lead">Four journeys. One family cheering each other on.</p></div><button className="invite-button inline" onClick={() => { setShowInvite(true); setCode(''); setError('') }}><Plus size={16}/> Invite family</button></div><div className="family-grid">{members.map((person) => { const ownLogs = logs.filter((log) => log.memberId === person.id); const latest = ownLogs[ownLogs.length - 1]; return <button key={person.id} className="family-card" onClick={() => onSelect(person.id)}><div className="family-card-head"><span className="avatar large" style={{ '--avatar': person.color } as React.CSSProperties}>{person.initials}</span><span className="family-card-chevron"><ArrowDownRight size={18}/></span></div><div className="family-relation">{person.relation.toUpperCase()}</div><h2>{person.name}</h2><p>{person.focus}</p><div className="family-card-stats"><div><strong>{ownLogs.length}</strong><span>sessions total</span></div><div><strong>{Math.min(100, Math.round(ownLogs.length / person.weeklyGoal * 100))}%</strong><span>weekly goal</span></div></div><div className="family-card-foot"><span>{latest ? `Last session ${new Date(latest.completedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}` : 'Ready for a first session'}</span><span className="level-small">{person.level}</span></div></button>})}</div><div className="family-note"><Users size={18}/><div><strong>Progress is personal.</strong><span>Each person has their own plan and history. You can celebrate the effort together without comparing scores.</span></div></div>{showInvite && <div className="modal-backdrop" role="presentation"><section className="invite-dialog-card" role="dialog" aria-modal="true" aria-labelledby="invite-heading"><button className="icon-button invite-close" onClick={() => setShowInvite(false)} aria-label="Close invite"><X size={18}/></button><div className="eyebrow">GROW YOUR FAMILY SPACE</div><h2 id="invite-heading">Invite a family member</h2><p>Choose the profile they’ll use. They need to create an account, then enter this one-time code to join.</p>{onInvite ? <><label className="invite-target-label">Profile<select value={target} onChange={(event) => setTarget(event.target.value as MemberId)}>{members.slice(1).map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}</select></label><button className="primary-button" disabled={busy} onClick={() => void createInvite()}>{busy ? 'Creating…' : code ? 'Create a new code' : 'Generate invite code'}</button>{code && <div className="invite-code-row"><code>{code}</code><button className="secondary-button" onClick={() => void copyCode()}>Copy code</button></div>}{error && <div className="auth-message">{error}</div>}</> : <p className="auth-message">Sign in and create your family space to generate invitations.</p>}<button className="auth-switch" onClick={() => setShowInvite(false)}>Done</button></section></div>}</>
}

function LibraryPage({ query, setQuery, kind, setKind, onExerciseOpen }: { query: string; setQuery: (s: string) => void; kind: string; setKind: (s: string) => void; onExerciseOpen: (exercise: Exercise) => void }) {
  const kinds = ['All', 'Strength', 'Mobility', 'Balance', 'Cardio']
  const filtered = useMemo(() => allExercises.filter((exercise) => (kind === 'All' || exercise.kind === kind.toLowerCase()) && `${exercise.name} ${exercise.focus} ${exercise.cue}`.toLowerCase().includes(query.toLowerCase())), [query, kind])
  return <><div className="welcome-row"><div><div className="eyebrow">MOVE WITH CONFIDENCE</div><h1>Exercise library<span>.</span></h1><p className="lead">Simple cues, a clear purpose, and room to adapt.</p></div><span className="library-count">{filtered.length} movements</span></div><div className="library-toolbar"><label className="search-field"><span>⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find a movement" aria-label="Search exercises"/></label><div className="filter-row">{kinds.map((value) => <button key={value} onClick={() => setKind(value)} className={kind === value ? 'selected' : ''}>{value}</button>)}</div></div><div className="exercise-grid">{filtered.map((exercise) => <article key={exercise.id} className="exercise-card"><div className="exercise-card-visual"><span className={`kind-tag ${exercise.kind}`}>{exercise.kind}</span><Illustration exercise={exercise} onOpen={onExerciseOpen}/></div><div className="exercise-card-copy"><div className="exercise-subtitle">{exercise.focus}</div><h2>{exercise.name}</h2><p>{exercise.cue}</p><div className="exercise-prescription"><span>{exercise.prescription}</span><span>{exercise.equipment}</span></div><details><summary>Make it easier · harder</summary><div className="variation"><strong>Easier</strong><span>{exercise.easier}</span><strong>Progress</strong><span>{exercise.harder}</span></div></details></div></article>)}</div>{filtered.length === 0 && <div className="empty-state"><Library size={26}/><strong>No movements found</strong><span>Try a different search or category.</span></div>}<div className="safety-note library-safety"><Heart size={15}/><span>Choose a comfortable range. Use support for balance movements. This library is for general fitness, not medical advice.</span></div></>
}

function ProgressPage({ member, logs, recommendation }: { member: FamilyMember; logs: WorkoutLog[]; recommendation: ReturnType<typeof recommendProgress> }) {
  const chartData = Array.from({ length: 8 }, (_, index) => { const date = new Date(); date.setDate(date.getDate() - (7 - index) * 7); const start = startOfWeek(date); return { week: `W${index + 1}`, sessions: logs.filter((log) => new Date(log.completedAt) >= start && new Date(log.completedAt) < new Date(start.getTime() + 7 * 86400000)).length } })
  return <><div className="welcome-row"><div><div className="eyebrow">YOUR JOURNEY</div><h1>Look how far you’ve come<span>.</span></h1><p className="lead">Progress measured in practice, not perfection.</p></div><span className="phase-pill">{member.level}</span></div><div className="progress-overview"><div className="progress-chart-card"><div className="chart-head"><div><div className="eyebrow">CONSISTENCY · LAST 8 WEEKS</div><h2>Your rhythm</h2></div><span className="chart-unit">sessions / week</span></div><div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><AreaChart data={chartData} margin={{ top: 10, right: 4, left: -26, bottom: 0 }}><defs><linearGradient id="sessions" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#6b866e" stopOpacity={0.22}/><stop offset="90%" stopColor="#6b866e" stopOpacity={0.01}/></linearGradient></defs><XAxis dataKey="week" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#92938c' }}/><YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#92938c' }}/><Tooltip contentStyle={{ border: '1px solid #e4e4db', borderRadius: 10, boxShadow: 'none' }}/><Area type="monotone" dataKey="sessions" stroke="#55735c" strokeWidth={2.5} fill="url(#sessions)"/></AreaChart></ResponsiveContainer></div></div><div className="recommendation-card"><span className={`recommendation-icon ${recommendation.safe ? 'safe' : ''}`}><Sparkles size={19}/></span><div className="eyebrow">NEXT SMALL STEP</div><h2>{recommendation.label}</h2><p>{recommendation.detail}</p><span className="no-score">Your program adapts to your actual sessions.</span></div></div><div className="progress-facts"><div className="progress-fact"><span className="eyebrow">PERSONAL RECORDS</span><h3>{logs.length ? `${logs.length} sessions logged` : 'Your first session awaits'}</h3><p>Every completed workout adds to your own history.</p></div><div className="progress-fact"><span className="eyebrow">RECENT ACTIVITY</span><h3>{logs.length ? new Date(logs[logs.length - 1]!.completedAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric' }) : 'Nothing logged yet'}</h3><p>{logs.length ? 'Keep building your baseline at a comfortable pace.' : 'Complete a workout to start your progress timeline.'}</p></div><div className="progress-fact"><span className="eyebrow">NEXT CHECK-IN</span><h3>In 4 weeks</h3><p>Repeat a simple baseline check when you feel ready.</p></div></div><div className="progress-history"><SectionTitle overline="YOUR HISTORY" title="Recent sessions"/>{logs.length ? [...logs].reverse().slice(0, 6).map((log) => <div className="history-row" key={log.id}><span className="history-check"><Check size={15}/></span><span className="history-title">{log.workoutId.split('-').join(' ')}</span><span className="history-date">{new Date(log.completedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span><span className="history-effort">Effort {log.rpe ?? '—'}/10</span>{log.discomfort && <span className="discomfort-flag">Discomfort noted</span>}</div>) : <div className="empty-inline">Your completed sessions will appear here.</div>}</div><div className="baseline-note"><MoveUpRight size={17}/><span>We don’t combine strength, mobility, and consistency into one health score. Each kind of progress deserves its own measure.</span></div></>
}

function CalendarPage({ member, day, onStart, complete }: { member: FamilyMember; day: number; onStart: (id: string) => void; complete: (id: string) => boolean }) {
  const first = new Date(); first.setDate(1); const offset = first.getDay(); const daysInMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  return <><div className="welcome-row"><div><div className="eyebrow">MAKE SPACE TO MOVE</div><h1>Your calendar<span>.</span></h1><p className="lead">A flexible plan, not a test you have to pass.</p></div><div className="month-title">{new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</div></div><div className="calendar-layout"><section className="month-card"><div className="month-grid">{weekday.map((d) => <span className="weekday-label" key={d}>{d}</span>)}{Array.from({ length: offset }, (_, i) => <span key={`blank-${i}`} />)}{Array.from({ length: daysInMonth }, (_, i) => { const date = i + 1; const selected = date === new Date().getDate(); const weekDay = new Date(new Date().getFullYear(), new Date().getMonth(), date).getDay(); const plan = planFor(member, weekDay); return <div key={date} className={`month-day ${selected ? 'selected' : ''}`}><span>{date}</span>{plan && <i className={plan.kind}/>}</div>})}</div><div className="calendar-legend"><span><i className="strength"/>Strength</span><span><i className="mobility"/>Movement</span><span><i className="rest-dot"/>Recovery</span></div></section><section className="agenda-card"><div className="eyebrow">THIS WEEK</div><h2>Coming up</h2>{Array.from({ length: 7 }, (_, i) => (day + i) % 7).map((weekdayIndex) => { const plan = planFor(member, weekdayIndex); return <div className="agenda-row" key={weekdayIndex}><span className="agenda-day">{weekday[weekdayIndex]}</span><span className={`agenda-mark ${plan?.kind ?? 'rest-dot'}`}/><div className="agenda-info"><strong>{plan?.title ?? 'Recovery day'}</strong><small>{plan ? `${plan.duration} min · ${plan.focus}` : 'Rest and reset'}</small></div>{plan && complete(plan.id) ? <Check className="agenda-done" size={16}/> : plan && <button className="agenda-play" onClick={() => onStart(plan.id)} aria-label={`Start ${plan.title}`}><Play size={13}/></button>}</div>})}</section></div><div className="calendar-flex-note"><Footprints size={18}/><span>Missed a session? Pick up with the next planned workout. There’s no need to stack sessions or catch up.</span></div></>
}

function SettingsPage({ member, onSelect, logs, reminderEnabled, reminderTime, onReminderEnabled, onReminderTime }: { member: FamilyMember; onSelect: (id: MemberId) => void; logs: WorkoutLog[]; reminderEnabled: boolean; reminderTime: string; onReminderEnabled: (enabled: boolean) => void; onReminderTime: (time: string) => void }) {
  return <><div className="welcome-row"><div><div className="eyebrow">YOUR FAMILY SPACE</div><h1>Settings & profiles<span>.</span></h1><p className="lead">Every program starts with the person doing it.</p></div></div><div className="settings-layout"><section className="settings-section"><div className="eyebrow">FAMILY MEMBERS</div><h2>Choose a profile</h2><p>Profiles are separate so each person can have their own goals, plan, and history.</p>{members.map((person) => <button key={person.id} className={`settings-member ${person.id === member.id ? 'current' : ''}`} onClick={() => onSelect(person.id)}><span className="avatar" style={{ '--avatar': person.color } as React.CSSProperties}>{person.initials}</span><span><strong>{person.name}</strong><small>{person.focus}</small></span>{person.id === member.id && <Check size={17}/>}</button>)}</section><section className="settings-section setup-section"><span className="setup-icon"><ShieldCheck size={20}/></span><div className="eyebrow">NEXT SETUP STEP</div><h2>Make it yours</h2><p>Before anyone starts, tailor their program around movement experience, equipment, preferred session length, and any movements they need to avoid.</p><div className="setup-list"><span><Check size={14}/> Experience & goals</span><span><Check size={14}/> Equipment at home</span><span><Check size={14}/> Movement preferences</span><span><Check size={14}/> Comfortable alternatives</span></div><button className="secondary-button" onClick={() => alert('Individual onboarding will be part of the next setup step.')}>Edit {member.name} profile <ArrowRight size={15}/></button></section></div><section className="settings-section reminder-section"><div><div className="eyebrow">DAILY WIND-DOWN</div><h2>Bedtime stretch reminder</h2><p>Choose a time for a gentle nudge to do your evening stretches. For now, Fitogether can remind you while it’s open; reliable alerts when it’s closed need server push.</p><label className="reminder-control"><input type="checkbox" checked={reminderEnabled} onChange={(event) => onReminderEnabled(event.target.checked)}/> Turn on daily reminder</label><label className="reminder-time">Reminder time <input type="time" value={reminderTime} onChange={(event) => onReminderTime(event.target.value)} disabled={!reminderEnabled}/></label></div><span className="local-badge">THIS DEVICE</span></section><div className="settings-section data-section"><div><div className="eyebrow">LOCAL PREVIEW DATA</div><h2>{logs.length} sessions saved on this device</h2><p>Shared workout history is available when signed into the family space.</p></div><span className="local-badge">FAMILY SYNC</span></div><div className="safety-note"><Heart size={15}/><span>Stop and seek qualified guidance for sharp pain, swelling, instability, dizziness, or other concerning symptoms.</span></div></>
}

function ExerciseDemoModal({ exercise, onClose }: { exercise: Exercise; onClose: () => void }) {
  const demo = exerciseDemo(exercise)
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [onClose])
  const singleImage = demo.start === demo.end
  return <div className="modal-backdrop demo-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className="demo-modal" role="dialog" aria-modal="true" aria-labelledby="demo-title"><header className="demo-header"><div><span className="eyebrow">MOVEMENT GUIDE · {exercise.focus}</span><h2 id="demo-title">{exercise.name}</h2></div><button className="icon-button" onClick={onClose} aria-label="Close movement guide"><X size={19}/></button></header><div className={`demo-stage ${singleImage ? 'single-demo' : ''}`}><figure><img src={demo.start} alt={singleImage ? `${exercise.name}: example position` : `${exercise.name}: starting position`}/><figcaption><b>1</b> {singleImage ? 'Example position' : 'Set up'}</figcaption></figure>{!singleImage && <><span className="demo-arrow" aria-hidden="true">→</span><figure><img src={demo.end} alt={`${exercise.name}: movement position`}/><figcaption><b>2</b> Move with control</figcaption></figure></>}</div><div className="demo-instructions"><div><span className="eyebrow">HOW TO DO IT</span><p>{exercise.cue}</p></div><div className="demo-dose"><span className="eyebrow">YOUR SET</span><strong>{exercise.prescription}</strong><small>{exercise.duration !== exercise.prescription ? `${exercise.duration} · ` : ''}{exercise.equipment !== 'None' ? exercise.equipment : ''}</small></div></div><div className="demo-adapt"><div><strong>Easier</strong><span>{exercise.easier}</span></div><div><strong>Progress</strong><span>{exercise.harder}</span></div></div><p className="demo-note">Illustrations are visual guides. Keep the movement comfortable and stop if you feel pain.</p></section></div>
}

function WorkoutModal({ plan, member, checked, setChecked, rpe, setRpe, discomfort, setDiscomfort, onClose, onFinish, onExerciseOpen }: { plan: NonNullable<ReturnType<typeof planFor>>; member: FamilyMember; checked: string[]; setChecked: (items: string[]) => void; rpe: number; setRpe: (v: number) => void; discomfort: boolean; setDiscomfort: (v: boolean) => void; onClose: () => void; onFinish: () => void; onExerciseOpen: (exercise: Exercise) => void }) {
  const allDone = checked.length === plan.exercises.length
  return <div className="modal-backdrop" role="presentation"><section className="workout-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div className="modal-header"><div><span className="eyebrow">{member.name.toUpperCase()} · TODAY</span><h2 id="modal-title">{plan.title}</h2><p>{plan.duration} minutes · Take your time</p></div><button className="icon-button" onClick={onClose} aria-label="Close workout"><X size={19}/></button></div><div className="session-progress"><span>{checked.length} of {plan.exercises.length} movements</span><div><i style={{ width: `${checked.length / plan.exercises.length * 100}%` }}/></div></div><div className="modal-exercises">{plan.exercises.map((exercise, index) => <div key={exercise.id} className={`session-exercise ${checked.includes(exercise.id) ? 'checked' : ''}`}><div className="session-index">{checked.includes(exercise.id) ? <Check size={15}/> : `0${index + 1}`}</div><Illustration compact exercise={exercise} onOpen={onExerciseOpen}/><div className="session-info"><h3>{exercise.name}</h3><span>{exercise.prescription} <i>·</i> {exercise.duration}</span><p>{exercise.cue}</p><div className="session-variation">Make it easier: {exercise.easier}</div></div><button className="exercise-check" aria-label={`Mark ${exercise.name} complete`} aria-pressed={checked.includes(exercise.id)} onClick={() => setChecked(checked.includes(exercise.id) ? checked.filter((id) => id !== exercise.id) : [...checked, exercise.id])}>{checked.includes(exercise.id) && <Check size={17}/>}</button></div>)}</div><div className="session-feedback"><label htmlFor="effort-range">How did it feel? <strong>{rpe}/10</strong></label><input id="effort-range" type="range" min="1" max="10" value={rpe} onChange={(event) => setRpe(Number(event.target.value))}/><span className="range-labels"><span>Easy</span><span>Challenging</span></span><label className="discomfort-check"><input type="checkbox" checked={discomfort} onChange={(event) => setDiscomfort(event.target.checked)}/><span>I noticed pain or discomfort</span></label>{discomfort && <p className="discomfort-hint">We’ll hold your progress steady. Stop any movement that feels painful.</p>}</div><div className="modal-footer"><button className="secondary-button" onClick={onClose}>Save for later</button><button className="primary-button" disabled={!allDone} onClick={onFinish}>{allDone ? <><Check size={16}/> Finish workout</> : `Complete all ${plan.exercises.length} movements`}</button></div></section></div>
}

export default App
