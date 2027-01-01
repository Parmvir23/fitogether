import { TrainingReviewPage } from './TrainingReviewPage'
import { programForDate } from './adaptiveProgression'
import type { CatalogItem } from './catalog'
import { useEffect, useRef, useState } from 'react'
import { Activity, ArrowRight, BarChart3, CalendarDays, Check, CircleHelp, Dumbbell, Footprints, Heart, House, Library, Menu, Play, ShieldCheck, Sparkles, X, Moon, Sun, Trophy } from 'lucide-react'
import { members, type Exercise, type FamilyMember, type MemberId, type WorkoutLog, type WorkoutPlan } from './domain'
import { defaultPreferences, exerciseLibrary, readPreferences, needsStrengthRecovery, trainingStage, weekStart, type TrainingPreferences } from './training'
import { TrainingSettings } from './TrainingSettings'
import { profileGender, type ProfileGender } from './privateProfile'
import { AdminPage } from './AdminPage'
import { WorkoutCueSettings } from './WorkoutCueSettings'
import { ProgramBuilder } from './ProgramBuilder'
import { activateLocalProgram, publishLocalRevision, readLocalPrograms, saveLocalDraft } from './programStore'
import { dateWeekNumber, generateTrainingProgram, internalSeed, isTrainingProgram, matchesTrainingDays, programWeekPlans, validateTrainingProgram, type TrainingProgram } from './trainingProgram'
import { AppearanceSettings, PlayerAvatar } from './Avatar'
import { ReportsPage } from './ReportsPage'
import { ProfileMenu } from './ProfileMenu'
import { WorkoutSession } from './WorkoutSession'
import { draftKey, readDrafts, removeDraft, writeDraft } from './sessionDraft'
import { canFinish, completedSets, newMovement, newWorkoutDraft, reportedSymptoms, type WorkoutDraft } from './workoutPerformance'
import { fromCloudLog, readLocalLogs, saveCloudLog, saveLocalLog } from './workoutLogStore'
import { availableQuestXp, gameProgress } from './game'
import { AchievementPreview, AchievementsPage, PlayerPanel, QuestHero } from './GameUI'
import { supabase } from './lib/supabase'
import { WorkoutDashboard } from './WorkoutDashboard'
import { planMinutes, prescribe, sessionsOverlap } from './sessionPlanning'
import { MovementGuide } from './MovementGuide'
import { ExerciseLibraryPage } from './ExerciseLibraryPage'
import { TrainingProgress, defaultReportPeriod, type ReportingData } from './TrainingProgress'
import { readPages } from './lib/supabase'
import { ProgressBenchmarks } from './ProgressBenchmarks'
import { MobilityPage, saveMobilityCloud } from './MobilityPage'
import { useDailyVocabulary, VocabularyPage, VocabularyShortcut } from './Vocabulary'
import { localDay, type MobilityLog, type MobilitySession, type MobilityType } from './mobility'

type Page = 'Today' | 'Mobility' | 'Workouts' | 'Program' | 'Training review' | 'Reports' | 'Library' | 'Progress' | 'Achievements' | 'Calendar' | 'Settings' | 'Admin' | 'Vocabulary'
const nav: { label: Page; icon: typeof House }[] = [
  { label: 'Today', icon: House }, { label: 'Workouts', icon: Dumbbell }, { label: 'Reports', icon: BarChart3 },
  { label: 'Mobility', icon: Sun }, { label: 'Library', icon: Library }, { label: 'Progress', icon: Activity }, { label: 'Achievements', icon: Trophy }, { label: 'Calendar', icon: CalendarDays }, { label: 'Settings', icon: CircleHelp },
]
const settingsSections = [
  { id: 'training', label: 'Training' },
  { id: 'name', label: 'Name' },
  { id: 'appearance', label: 'Appearance' },
  { id: 'reminders', label: 'Reminders' },
  { id: 'account', label: 'Account' },
] as const
type SettingsSection = typeof settingsSections[number]['id']
const weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
export interface CloudIdentity { familyId: string; memberKey: string; accountId: string; displayName: string }
interface PrivateProfile { age: number | null; gender: ProfileGender | null; completed: boolean }
function readLocalProfiles(): Partial<Record<MemberId, PrivateProfile>> {
  try {
    const raw = JSON.parse(localStorage.getItem('fitogether-private-profiles') ?? '{}') as Partial<Record<MemberId, PrivateProfile>>
    return Object.fromEntries(members.filter(m => raw[m.id]).map(m => {
      const p = raw[m.id]!
      return [m.id, { age: Number.isInteger(p.age) && p.age! >= 18 && p.age! <= 120 ? p.age : null, gender: profileGender(p.gender), completed: p.completed === true }]
    }))
  } catch { return {} }
}

function App({ cloudIdentity }: { cloudIdentity?: CloudIdentity }) {
  const dailyVocabulary = useDailyVocabulary()
  const [page, selectPage] = useState<Page>('Today')
  const [settingsSection, setSettingsSection] = useState<SettingsSection>('training')
  const [returnToProgram, setReturnToProgram] = useState(false)
  const [trainingDirty, setTrainingDirty] = useState(false)
  const [setupDirty, setSetupDirty] = useState(false)
  const [nameDirty, setNameDirty] = useState(false)
  const [appearanceDirty, setAppearanceDirty] = useState(false)
  const settingsDirty = trainingDirty || nameDirty || appearanceDirty
  useEffect(() => {
    if (!settingsDirty && !setupDirty) return
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = true }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [settingsDirty, setupDirty])
  function setPage(next: Page) {
    if (page === 'Settings' && next !== page && settingsDirty && !window.confirm('Leave Settings and discard unsaved changes?')) return
    if (next === 'Settings' && next !== page) setSettingsSection('training')
    if (page === 'Settings' && next !== page) setReturnToProgram(false)
    selectPage(next)
  }
  function dismissSetup() {
    if (!setupDirty || window.confirm('Close setup and discard unsaved changes?')) setShowSetup(false)
  }
  const [isAdmin,setIsAdmin] = useState(false)
  useEffect(() => {
    if (!cloudIdentity || !supabase) return
    const controller = new AbortController()
    void supabase.rpc('can_invite_fitogether').abortSignal(controller.signal).then(({data}) => {
      if (!controller.signal.aborted) setIsAdmin(data === true)
    })
    return () => controller.abort()
  }, [cloudIdentity])
  const adminNav = { label: 'Admin' as const, icon: ShieldCheck }
  const navigation = isAdmin ? [...nav, adminNav] : nav
  const mobileNav = isAdmin ? [...nav.slice(0, 5), adminNav] : nav.slice(0, 5)
  const [memberId] = useState<MemberId>(() => {
    if (cloudIdentity && members.some((member) => member.id === cloudIdentity.memberKey)) return cloudIdentity.memberKey as MemberId
    try { const id = localStorage.getItem('fitogether-member'); return members.find((m) => m.id === id)?.id ?? 'you' } catch { return 'you' }
  })
  const [profileMembers, setProfileMembers] = useState(() => members.filter(m => m.id === memberId).map(m => {
    if (cloudIdentity) {
      const name = cloudIdentity.displayName
      return { ...m, name, initials: name.split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase() }
    }
    try {
      const name = localStorage.getItem('fitogether-player-name-' + m.id) || m.name
      return { ...m, name, initials: name.split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase() }
    } catch { return m }
  }))
  const [logs, setLogs] = useState<WorkoutLog[]>(() => cloudIdentity ? [] : readLocalLogs())
  const [logsReady, setLogsReady] = useState(!cloudIdentity)
  const [preferences, setPreferences] = useState<Partial<Record<MemberId, TrainingPreferences>>>(() => {
    if (cloudIdentity) return {}
    try {
      const raw = JSON.parse(localStorage.getItem('fitogether-training-preferences') ?? '{}') as Record<string, unknown>
      return Object.fromEntries(members.filter(m => raw[m.id]).map(m => [m.id, readPreferences(raw[m.id])]))
    } catch { return {} }
  })
  const [programDataReady, setProgramDataReady] = useState(!cloudIdentity)
  const [trainingPrefsReady, setTrainingPrefsReady] = useState(!cloudIdentity)
  const [scheduleLoadError, setScheduleLoadError] = useState('')
  const [reportPeriod,setReportPeriod] = useState(defaultReportPeriod)
  const [mobilityReady,setMobilityReady] = useState(!cloudIdentity)
  const [programSelection, setProgramSelection] = useState<{week:number;day?:number}>({week:0})
  const [programs, setPrograms] = useState<TrainingProgram[]>(() => cloudIdentity ? [] : readLocalPrograms(memberId))
  const [profiles, setProfiles] = useState<Partial<Record<MemberId, PrivateProfile>>>(() => cloudIdentity ? {} : readLocalProfiles())
  const [profileReady, setProfileReady] = useState(!cloudIdentity)
  const [profileError, setProfileError] = useState(false)
  const [showSetup, setShowSetup] = useState(false)
  const workoutDraftKey = draftKey(cloudIdentity?.familyId,memberId,cloudIdentity?.accountId)
  const [drafts,setDrafts] = useState(() => readDrafts(workoutDraftKey))
  const [workoutDraft,setWorkoutDraft] = useState<WorkoutDraft | null>(null)
  const savingWorkout = useRef(false)
  const [draftStorageError,setDraftStorageError] = useState(false)
  const [demoExercise, setDemoExercise] = useState<Exercise | CatalogItem | null>(null)
  const mobilityKey = 'fitogether-mobility-v1:' + memberId
  const [mobilityHistory, setMobilityHistory] = useState<MobilityLog[]>(() => {
    if (cloudIdentity) return []
    try { const value: unknown = JSON.parse(localStorage.getItem(mobilityKey) ?? '[]'); return Array.isArray(value) ? value : [] } catch { return [] }
  })
  useEffect(() => {
    if (!cloudIdentity || !supabase) return
    let active = true
    const client = supabase
    void readPages((from,to) => client.from('mobility_sessions').select().order('local_day').order('id').range(from,to),()=>active).then(({ data, error }) => {
      if (!active) return
      if (error) { setNotice('Mobility history could not be loaded. Check the database migration.'); return }
      setMobilityReady(true)
      setMobilityHistory((data ?? []).map(row => ({ id: row.id, type: row.session_type, day: row.local_day, minutes: row.duration, regions: row.regions, exerciseIds: row.exercise_ids, completedAt: row.completed_at, feedback:row.feedback ?? undefined })))
    })
    return () => { active = false }
  }, [cloudIdentity])
  const completeMobility = async (session: MobilitySession) => {
    const completedAt = new Date().toISOString()
    const entry: MobilityLog = cloudIdentity ? await saveMobilityCloud(session) : {
      id: crypto.randomUUID(), type: session.type, day: localDay(), minutes: session.minutes, regions: session.regions,
      exerciseIds: session.steps.map(s => s.exercise.id), completedAt, feedback:session.feedback
    }
    const next = [...mobilityHistory.filter(h => h.type !== entry.type || h.day !== entry.day), entry]
    if (!cloudIdentity) localStorage.setItem(mobilityKey, JSON.stringify(next))
    setMobilityHistory(next)
  }
  const openMobilityGuide = (id: string) => { const e = exerciseLibrary.find(x => x.id === id); if (e) setDemoExercise(e) }
  const [mobilityType, setMobilityType] = useState<MobilityType>('morning')
  const [mobilityWorkout, setMobilityWorkout] = useState<WorkoutPlan>()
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
    const client = supabase
    void readPages((from,to) => client.from('workout_logs').select('*').eq('family_id',cloudIdentity.familyId)
      .eq('member_key',cloudIdentity.memberKey).order('completed_at').order('id').range(from,to),()=>active).then(({data,error}) => {
      if (!active) return
      if (error) { setNotice(`Could not load your workouts: ${error.message}`); return }
      setLogs((data ?? []).flatMap(row => { const log = fromCloudLog(row); return log ? [log] : [] }))
      setLogsReady(true)
    })
    return () => { active = false }
  }, [cloudIdentity])
  useEffect(() => {
    if (!cloudIdentity || !supabase) return
    let active = true
    void supabase.from('family_training_preferences').select('member_key, preferences').eq('family_id', cloudIdentity.familyId).eq('member_key', cloudIdentity.memberKey).then(({ data, error }) => {
      if (!active) return
      if (error) { setScheduleLoadError('Training preferences could not load. Check your connection and reload.'); return }
      const loaded: Partial<Record<MemberId, TrainingPreferences>> = {}
      for (const row of data ?? []) {
        const person = members.find(m => m.id === row.member_key)
        if (person) loaded[person.id] = readPreferences(row.preferences)
      }
      setPreferences(loaded)
      setTrainingPrefsReady(true)
    })
    return () => { active = false }
  }, [cloudIdentity])
  useEffect(() => {
    if (!cloudIdentity || !supabase) return
    let active = true
    const client = supabase
    void readPages((from,to)=>client.from('training_programs').select('id, status, program_version, program')
      .eq('family_id',cloudIdentity.familyId).eq('member_key',cloudIdentity.memberKey).order('id').range(from,to),()=>active)
      .then(({ data, error }) => {
        if (!active) return
        if (error) { setScheduleLoadError(error.code === 'PGRST205' ? 'The saved program table is unavailable.' : 'Saved programs could not load. Check your connection and reload.'); return }
        setProgramDataReady(true)
        setPrograms((data ?? []).flatMap(row => {
          if (typeof row.id !== 'string' || !isTrainingProgram(row.program) || !['draft','active','archived'].includes(row.status) || !Number.isInteger(row.program_version)) return []
          return [{ ...row.program, id:row.id, status:row.status, version:row.program_version }]
        }))
      })
    return () => { active = false }
  }, [cloudIdentity])
  useEffect(() => {
    if (!cloudIdentity || !supabase) return
    let active = true
    void supabase.from('private_training_profiles').select('age, gender, setup_completed_at')
      .eq('family_id', cloudIdentity.familyId).eq('member_key', cloudIdentity.memberKey).maybeSingle().then(({ data, error }) => {
        if (!active) return
        if (error) { setNotice('Profile setup could not load. Apply the private training profiles migration.'); setProfileError(true); setProfileReady(false); return }
        const person = members.find(m => m.id === cloudIdentity.memberKey)
        if (person && data) setProfiles({ [person.id]: { age: data.age ?? null, gender: profileGender(data.gender), completed: !!data.setup_completed_at } })
        setProfileReady(true)
      })
    return () => { active = false }
  }, [cloudIdentity])
  useEffect(() => {
    const canEdit = !cloudIdentity || cloudIdentity.memberKey === memberId
    setShowSetup(profileReady && trainingPrefsReady && canEdit && !profiles[memberId]?.completed)
  }, [profileReady, trainingPrefsReady, cloudIdentity, memberId, profiles])
  const savePreferences = async (value: TrainingPreferences) => {
    if (cloudIdentity) {
      if (!supabase || memberId !== cloudIdentity.memberKey) throw new Error('Only the profile owner can save preferences.')
      const { error } = await supabase.from('family_training_preferences').upsert({
        family_id: cloudIdentity.familyId, member_key: memberId, preferences: value, updated_at: new Date().toISOString()
      }, { onConflict: 'family_id,member_key' })
      if (error) throw new Error('Could not save preferences: ' + error.message)
    }
    const next = { ...preferences, [memberId]: value }
    if (!cloudIdentity) localStorage.setItem('fitogether-training-preferences', JSON.stringify(next))
    setPreferences(next)
  }
  const saveTrainingProfile = async (value: TrainingPreferences, age: number | null, gender: ProfileGender | null) => {
    if (cloudIdentity && memberId !== cloudIdentity.memberKey) throw new Error('Only the profile owner can edit these details.')
    await savePreferences(value)
    if (cloudIdentity) {
      if (!supabase) throw new Error('Cloud storage is unavailable.')
      const { error } = await supabase.from('private_training_profiles').upsert({
        family_id: cloudIdentity.familyId, member_key: memberId, age, gender, setup_completed_at: new Date().toISOString()
      }, { onConflict: 'family_id,member_key' })
      if (error) throw new Error('Could not save private profile: ' + error.message)
    }
    const next = { ...profiles, [memberId]: { age, gender, completed: true } }
    if (!cloudIdentity) localStorage.setItem('fitogether-private-profiles', JSON.stringify(next))
    setProfiles(next)
    setShowSetup(false)
    setNotice('Training profile saved.')
    window.setTimeout(() => setNotice(''), 3200)
  }
  const saveProgramDraft = async (value: TrainingProgram) => {
    if (cloudIdentity) {
      if (!supabase || memberId !== cloudIdentity.memberKey) throw new Error('Only this profile owner can save a program.')
      const draft = { ...value, status:'draft' as const }
      const { error } = await supabase.rpc('save_training_program_draft', {
        target_program_id:draft.id, target_member_key:memberId, target_generator_version:draft.generatorVersion,
        target_program_version:draft.version, target_generation_seed:draft.seed,
        target_settings_snapshot:draft.settingsSnapshot, target_program:draft,
      })
      if (error) throw new Error('Could not save program draft: ' + error.message)
      setPrograms(current => [...current.filter(item => item.id !== draft.id && item.status !== 'draft'), draft])
    } else setPrograms(saveLocalDraft(memberId, value))
  }
  const activateProgram = async (id: string) => {
    if (cloudIdentity) {
      if (!supabase || memberId !== cloudIdentity.memberKey) throw new Error('Only this profile owner can activate a program.')
      const { error } = await supabase.rpc('activate_training_program', { target_program_id:id })
      if (error) throw new Error('Could not activate program: ' + error.message)
      setPrograms(current => current.map(item => item.id === id ? { ...item, status:'active', activatedAt:item.activatedAt ?? new Date().toISOString() } : item.status === 'active' ? { ...item, status:'archived' } : item))
    } else setPrograms(activateLocalProgram(memberId, id))
  }
  const commitRevision = async (baseId: string, next: TrainingProgram) => {
    if (cloudIdentity) {
      if (!supabase || memberId !== cloudIdentity.memberKey) throw new Error('Only this profile owner can update the program.')
      const {error} = await supabase.rpc('apply_training_program_revision',{target_parent_id:baseId,target_program:next,target_timezone:Intl.DateTimeFormat().resolvedOptions().timeZone})
      if (error) throw new Error(error.message)
      setPrograms(current => [...current.filter(item => item.id !== next.id).map(item => item.id === baseId ? {...item,status:'archived' as const} : item),{...next,status:'active',activatedAt:new Date().toISOString()}])
    } else setPrograms(publishLocalRevision(memberId,baseId,next))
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
  const activeProgram = programs.find(program => program.status === 'active') ?? null
  const draftProgram = programs.find(program => program.status === 'draft') ?? null
  const activeProgramValid = !!activeProgram && validateTrainingProgram(activeProgram, prefs, logs.filter(log => log.memberId === memberId)).length === 0
  const scheduleChanged = !!activeProgram && !matchesTrainingDays(activeProgram, prefs)
  const previewProgram = !programDataReady || !trainingPrefsReady || (activeProgram && !scheduleChanged)
    ? undefined : generateTrainingProgram(prefs, logs, memberId, internalSeed, today, cloudIdentity?.familyId)
  const updatedSchedulePreview = scheduleChanged && !!previewProgram?.program && !scheduleLoadError
  const planIssue = scheduleLoadError || previewProgram?.errors[0] ||
    (activeProgram && !activeProgramValid && !updatedSchedulePreview ? 'Review your program after changing your training settings.' : undefined)
  const scheduleNotice = planIssue ? { title: 'Plan unavailable', label: 'Unavailable', message: planIssue }
    : !programDataReady || !trainingPrefsReady ? { title: 'Loading plan', label: 'Loading', message: 'Checking your training schedule.' }
    : undefined
  const planForDate = (date: Date) => {
    const active = activeProgram && activeProgramValid ? programForDate(activeProgram,programs,date) : undefined
    return programWeekPlans(active ?? previewProgram?.program, date).map(plan => {
      if (scheduleNotice) return { ...plan, title: scheduleNotice.title, focus: scheduleNotice.message }
      return active ? plan : { ...plan, programId:undefined, programVersion:undefined }
    })
  }
  const weekPlans = planForDate(today)
  const tomorrow = new Date(today); tomorrow.setDate(tomorrow.getDate() + 1)
  const getPlan = (weekday: number): WorkoutPlan => weekPlans[weekday]!
  const todaysPlanValue = getPlan(day)
  const todaysPlan = todaysPlanValue.exercises.length ? todaysPlanValue : undefined
  const activePlan = workoutDraft?.execution.plan
  const stage = trainingStage(logs, memberId, today)
  const memberLogs = logs.filter((log) => log.memberId === member.id)
  const player = gameProgress(memberLogs, today)
  const weekLogs = memberLogs.filter((log) => new Date(log.completedAt).getTime() >= startOfWeek(today).getTime())
  const trainingReport: ReportingData = {logs:memberLogs,mobility:mobilityHistory,programs,now:today,period:reportPeriod,onPeriod:setReportPeriod,
    ready:logsReady && mobilityReady && programDataReady}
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
  const updateWorkoutDraft = (next: WorkoutDraft) => {
    setWorkoutDraft(next)
    try {
      writeDraft(workoutDraftKey,next)
      setDrafts(readDrafts(workoutDraftKey))
      setDraftStorageError(false)
    } catch { setDraftStorageError(true) }
  }
  const closeWorkout = () => {
    if (draftStorageError) {
      setNotice('This browser could not save the draft. Keep the session open or finish and save it.')
      return
    }
    setWorkoutDraft(null)
  }
  const saveLog = async () => {
    if (savingWorkout.current || !workoutDraft || !canFinish(workoutDraft.execution)) throw new Error('Review the workout before saving.')
    savingWorkout.current = true
    const {execution,id,rpe} = workoutDraft
    const plan = execution.plan
    const exerciseIds = execution.movements.filter(item => completedSets(item).length).map(item => item.exercise.id)
    const record: WorkoutLog = {id,memberId,workoutId:plan.id,workoutKind:plan.kind,sessionType:plan.sessionType,
      completedAt:new Date().toISOString(),rpe,discomfort:reportedSymptoms(execution),exerciseIds,
      programId:plan.programId,programVersion:plan.programVersion,execution}
    try {
      const result = cloudIdentity ? await saveCloudLog(record,cloudIdentity) : await saveLocalLog(record)
      setLogs(current => current.some(log => log.id === result.record.id) ? current : [...current,result.record])
      if (result.created) {
        const after = gameProgress([...memberLogs,result.record],new Date())
        const earned = after.xp - player.xp
        const unlocked = after.achievements.filter(a => a.current >= a.goal && !player.achievements.some(b => b.id === a.id && b.current >= b.goal))
        const rewards = [earned > 0 ? `+${earned} XP` : '', after.level > player.level ? `Level ${after.level} reached` : '', ...unlocked.map(a => `Badge: ${a.name}`)].filter(Boolean)
        setNotice(`Quest complete${rewards.length ? ' · ' + rewards.join(' · ') : ''}`)
      } else setNotice('This workout was already saved.')
      try { removeDraft(workoutDraftKey,plan.id); setDrafts(readDrafts(workoutDraftKey)) } catch { /* The saved workout remains authoritative. */ }
      setWorkoutDraft(null)
      window.setTimeout(() => setNotice(''),6500)
    } finally { savingWorkout.current = false }
  }
  const begin = (id?: string) => {
    setNotice('')
    if (!logsReady || !trainingPrefsReady || !programDataReady) { setNotice('Your workout history and training settings must load before starting.'); return }
    if (cloudIdentity && memberId !== cloudIdentity.memberKey) { setNotice('Sign in to your own profile to log a workout.'); return }
    const plan = id ? weekPlans.find(item => item.id === id) : todaysPlan
    const sessionId = id ?? plan?.id
    if (memberLogs.some(log => log.workoutId === sessionId)) { setNotice('This workout was already saved.'); return }
    const draft = readDrafts(workoutDraftKey).find(item => item.execution.plan.id === sessionId)
    if (draft) { updateWorkoutDraft(draft); return }
    if (!plan?.exercises.length) { setNotice(planIssue ?? 'This is a planned rest day. Choose a scheduled training day or open mobility.'); return }
    const recentOverlap = plan.sessionType ? memberLogs.some(log => {
      const elapsed = Date.now() - Date.parse(log.completedAt)
      if (elapsed < 0 || elapsed >= 24 * 60 * 60 * 1000) return false
      if (log.discomfort || (log.rpe ?? 0) >= 8) return true
      if (log.workoutKind !== 'strength') return false
      const historicalProgram = programs.find(item => item.id === log.programId)
      const previous = log.sessionType ?? historicalProgram?.weeks[0]?.sessions.find(item => item.day === Number(log.workoutId.split('-').slice(-1)[0]))?.sessionType
      return sessionsOverlap(plan.sessionType, previous)
    }) || needsStrengthRecovery(memberLogs.filter(log => !log.workoutKind),memberId)
      : needsStrengthRecovery(logs,memberId)
    if (plan.kind === 'strength' && recentOverlap) { setNotice('You trained strength recently. Choose a mobility or recovery session today.'); return }
    updateWorkoutDraft(newWorkoutDraft(plan))
  }
  const swapExercise = (index: number, next: Exercise) => {
    if (!workoutDraft) return
    const {execution} = workoutDraft
    const movement = execution.movements[index]
    if (!movement || movement.resolved || movement.sets.some(set => set.status === 'completed' || (set.status === 'removed' && set.amount !== undefined) || !!set.sensation)) return
    const replacement = execution.plan.sessionType ? prescribe(next,prefs,movement.target.count) : next
    const updated = execution.movements.map((item,i) => i === index ? newMovement(item.original,replacement) : item)
    if (execution.plan.sessionType && planMinutes(updated.map(item => item.exercise)) > prefs.minutes) {
      setNotice('That substitution would exceed your session length.')
      return
    }
    updateWorkoutDraft({...workoutDraft,execution:{...execution,movements:updated}})
  }
  const complete = (id: string) => logs.some((log) => log.memberId === memberId && log.workoutId === id)

  const signOut = async () => {
    if (!supabase || ((settingsDirty || setupDirty) && !window.confirm('Sign out and discard unsaved changes?'))) return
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
      <nav className="main-nav" aria-label="Main navigation">{navigation.map(({ label, icon: Icon }) => <button key={label} className={`nav-item ${page === label ? 'active' : ''}`} aria-current={page === label ? 'page' : undefined} onClick={() => { setPage(label); setMobileMenu(false) }}><Icon size={18}/><span>{label}</span>{label === 'Today' && page === 'Today' && <span className="nav-marker"/>}</button>)}</nav>
      <div className="sidebar-bottom"><VocabularyShortcut daily={dailyVocabulary} current={page === 'Vocabulary'} onOpen={() => { setPage('Vocabulary'); setMobileMenu(false) }}/><button className="invite-button" onClick={() => { setPage('Reports'); setMobileMenu(false) }}><BarChart3 size={16}/> Friends & reports</button><div className="sidebar-foot"><ShieldCheck size={14}/> Your player profile</div></div>
    </aside>
    {mobileMenu && <button className="scrim" aria-label="Close navigation" onClick={() => setMobileMenu(false)}/>}
    <main className="main-area">
      <header className="topbar"><div className="topbar-left"><button className="icon-button mobile-menu-button" onClick={() => setMobileMenu(true)} aria-label="Open menu"><Menu size={20}/></button><span className="breadcrumbs">Player space <span>/</span> {page}</span></div><div className="topbar-right"><div className="today-date">{today.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}</div><button className="icon-button theme-toggle" onClick={toggleTheme} aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`} title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}>{theme === 'light' ? <Moon size={17}/> : <Sun size={17}/>}</button><ProfileMenu name={member.name} initials={member.initials} color={member.color} avatarId={prefs.avatarId} onSettings={() => setPage('Settings')} onSignOut={cloudIdentity ? signOut : undefined}/></div></header>
      <div className="page-content">
        {profileError && <div className="setup-banner" role="alert"><div><strong>Database setup needed</strong><span>Apply the private training profiles migration in Supabase, then reload.</span></div></div>}
        {page === 'Today' && profileReady && (!cloudIdentity || cloudIdentity.memberKey === memberId) && !profiles[memberId]?.completed &&
          <div className="setup-banner"><div><strong>Finish your training setup</strong><span>Choose your fitness level, equipment and session length.</span></div><button className="secondary-button" onClick={() => setShowSetup(true)}>Open checklist <ArrowRight size={15}/></button></div>}
        {page === 'Today' && updatedSchedulePreview && <p className="program-warning" role="status">Previewing your new training days. Review the schedule in Workouts.</p>}
        {page === 'Today' && <TodayPage scheduleNotice={scheduleNotice} preferences={preferences} onChooseAvatar={() => { setPage('Settings'); setSettingsSection('appearance') }} member={member} nextPlan={planForDate(tomorrow)[tomorrow.getDay()]!} personalLogs={memberLogs} stage={stage} player={player} day={day} getPlan={getPlan} plan={todaysPlan} logs={weekLogs} completed={todaysPlan ? complete(todaysPlan.id) : false} onStart={() => todaysPlan && begin(todaysPlan.id)} onNavigate={setPage} onPlan={begin} mobilityHistory={mobilityHistory} onMobility={type => { setReturnWorkout(null); setMobilityWorkout(undefined); setMobilityType(type); setPage('Mobility') }}/>}
        {activeProgram && (page === 'Today' || page === 'Workouts' || page === 'Progress' || page === 'Reports') &&
          <div className="setup-banner"><div><strong>Your training review</strong><span>Review your own results and next week’s plan.</span></div>
            <button className="secondary-button" onClick={() => setPage('Training review')}>Open review <ArrowRight size={15}/></button></div>}
        {page === 'Training review' && activeProgram && logsReady && trainingPrefsReady && programDataReady &&
          <TrainingReviewPage program={activeProgram} programs={programs} member={memberId} logs={memberLogs} prefs={prefs} onSaveSettings={savePreferences}
            onCommit={commitRevision} onBack={() => setPage('Workouts')} onBuilder={() => setPage('Program')}/>}
        {page === 'Training review' && !(activeProgram && logsReady && trainingPrefsReady && programDataReady) &&
          <p role="status">Your active program and workout history must load before review.</p>}
        {page === 'Workouts' && drafts.some(draft => !complete(draft.execution.plan.id)) && <section className="settings-section">
          <h2>In progress on this device</h2>
          {drafts.filter(draft => !complete(draft.execution.plan.id)).map(draft => <button key={draft.id} className="secondary-button" onClick={() => begin(draft.execution.plan.id)}>Resume {draft.execution.plan.title}</button>)}
        </section>}
        {page === 'Workouts' && <WorkoutDashboard today={today} getPlan={getPlan} activeWeek={activeProgram && activeProgramValid ? Math.min(4, dateWeekNumber(today,activeProgram.startDate) + 1) : undefined} complete={complete} onStart={begin} onPreviewExercise={setDemoExercise} onProgram={day => { setProgramSelection({week:0,day}); setPage('Program') }} onSettings={() => setPage('Settings')} onMobility={() => { setReturnWorkout(null); setMobilityWorkout(undefined); setMobilityType('morning'); setPage('Mobility') }} scheduleNotice={scheduleNotice} updatedSchedulePreview={updatedSchedulePreview}/>}
        {page === 'Program' && (!programDataReady || !trainingPrefsReady) && <p role="status">{scheduleLoadError || 'Loading your training profile and programs…'}</p>}
        {page === 'Program' && programDataReady && trainingPrefsReady && <ProgramBuilder key={memberId} memberId={memberId} profileScope={cloudIdentity?.familyId} selection={programSelection} onSelectionChange={setProgramSelection} prefs={prefs} logs={memberLogs} draft={draftProgram} active={activeProgram} archived={programs.filter(program => program.status === 'archived')} onBack={() => setPage('Workouts')} onEditProfile={() => { setPage('Settings'); setReturnToProgram(true) }} onSaveDraft={saveProgramDraft} onActivate={activateProgram} onExerciseOpen={exercise => setDemoExercise(exercise)}/>}
        {page === 'Reports' && <ReportsPage member={member} avatarId={prefs.avatarId} logs={memberLogs} cloud={!!cloudIdentity} training={trainingReport} onTraining={() => setPage('Progress')}/>}
        {page === 'Library' && <ExerciseLibraryPage prefs={prefs} logs={memberLogs} onSave={savePreferences} onOpen={setDemoExercise} cloud={!!cloudIdentity}/>}
        {page === 'Mobility' && <MobilityPage key={mobilityType} initialType={mobilityType} scheduled={mobilityWorkout ?? todaysPlan} initialTiming={mobilityWorkout ? (returnWorkout ? 'before' : 'after') : 'standalone'} prefs={prefs} logs={memberLogs} history={mobilityHistory} onComplete={completeMobility} onOpen={openMobilityGuide} onSavePreferences={savePreferences} onReturn={returnWorkout ? () => { const id = returnWorkout; setReturnWorkout(null); setPage('Workouts'); begin(id) } : undefined}/>}
        {page === 'Achievements' && <AchievementsPage progress={player}/>}
        {page === 'Progress' && <TrainingProgress data={trainingReport} member={member} avatarId={prefs.avatarId} player={player} onAchievements={() => setPage('Achievements')}>
          <ProgressBenchmarks key={memberId} cloud={!!cloudIdentity} member={memberId}/>
        </TrainingProgress>}
        {page === 'Calendar' && <CalendarPage today={today} getDatePlan={date => planForDate(date)[date.getDay()]!} day={day} onStart={begin} complete={complete}/>}
        {page === 'Admin' && isAdmin && <AdminPage/>}
        {page === 'Vocabulary' && <VocabularyPage daily={dailyVocabulary} profileKey={cloudIdentity?.accountId ?? `local:${memberId}`}/>}
        {page === 'Settings' && <SettingsPage onBackToProgram={returnToProgram ? () => setPage('Program') : undefined} section={settingsSection} onSectionChange={setSettingsSection} member={member} onSaveName={saveName} onNameDirty={setNameDirty} logs={memberLogs}
          reminderEnabled={reminderEnabled} reminderTime={reminderTime}
          onReminderEnabled={async enabled => {
            if (enabled && 'Notification' in window && Notification.permission === 'default') await Notification.requestPermission()
            setReminderEnabled(enabled); localStorage.setItem('fitogether-bedtime-reminder', enabled ? 'on' : 'off')
          }}
          onReminderTime={time => { setReminderTime(time); localStorage.setItem('fitogether-bedtime-time', time) }}
          training={profileReady && trainingPrefsReady ? <TrainingSettings key={memberId} name={member.name} value={prefs}
            age={profiles[memberId]?.age ?? null} gender={profiles[memberId]?.gender ?? null} editable={!cloudIdentity || cloudIdentity.memberKey === memberId}
            onSave={saveTrainingProfile} onDirtyChange={setTrainingDirty} stage={stage}/> : <p role="status">{profileError || scheduleLoadError ? 'Training settings could not load. Reload to try again.' : 'Loading your training settings…'}</p>}
          appearance={<AppearanceSettings value={prefs} editable={profileReady && trainingPrefsReady} onDirtyChange={setAppearanceDirty}
            onSave={async value => { await savePreferences(value); setNotice('Appearance saved.'); window.setTimeout(() => setNotice(''), 3200) }}/>}
          onSignOut={cloudIdentity ? signOut : undefined}/>}
      </div>
      <nav className="mobile-nav" aria-label="Quick navigation">{mobileNav.map(({ label, icon: Icon }) => <button key={label} className={page === label ? 'active' : ''} aria-current={page === label ? 'page' : undefined} onClick={() => setPage(label)}><Icon size={19}/><span>{label}</span></button>)}</nav>
    </main>
    {showSetup && profileReady && <div className="modal-backdrop setup-backdrop" role="presentation"><section className="setup-dialog" role="dialog" aria-modal="true" aria-label="Training setup checklist">
      <button className="icon-button setup-close" onClick={dismissSetup} aria-label="Close setup"><X size={18}/></button>
      <TrainingSettings key={memberId} name={member.name} value={prefs} age={profiles[memberId]?.age ?? null} gender={profiles[memberId]?.gender ?? null} editable={!cloudIdentity || cloudIdentity.memberKey === memberId} onSave={saveTrainingProfile} stage={stage} onDirtyChange={setSetupDirty} setup/>
      <button className="auth-switch" onClick={dismissSetup}>Do this later</button>
    </section></div>}
    {activePlan && workoutDraft && <WorkoutSession draft={workoutDraft} onChange={updateWorkoutDraft} onClose={closeWorkout}
      onFinish={saveLog} storageError={draftStorageError} onExerciseOpen={setDemoExercise} prefs={prefs} onSwap={swapExercise} history={memberLogs}
      onSavePreferences={savePreferences} onMobility={type => {
        if (type === 'morning' && draftStorageError) { closeWorkout(); return }
        setReturnWorkout(type === 'morning' ? activePlan.id : null); setMobilityWorkout(activePlan)
        setWorkoutDraft(null); setMobilityType(type); setPage('Mobility')
      }}/>}

    {demoExercise && <MovementGuide key={demoExercise.id} exercise={demoExercise} onClose={() => setDemoExercise(null)}/>}
    {notice && <div className="toast" role="status">{notice.startsWith('Quest complete') ? <Sparkles size={17}/> : <Check size={17}/ >}{notice}<button onClick={() => setNotice('')} aria-label="Dismiss"><X size={15}/></button></div>}
  </div>
}

function startOfWeek(date: Date) { return weekStart(date) }
function SectionTitle({ overline, title, action }: { overline?: string; title: string; action?: React.ReactNode }) { return <div className="section-title"> <div>{overline && <div className="eyebrow">{overline}</div>}<h2>{title}</h2></div>{action}</div> }
function TodayPage({ scheduleNotice, preferences, onChooseAvatar, member, personalLogs, stage, player, day, getPlan, nextPlan, plan, logs, completed, onStart, onNavigate, onPlan, mobilityHistory, onMobility }: { scheduleNotice?: { title: string; label: string; message: string }; mobilityHistory: MobilityLog[]; onMobility: (type: MobilityType) => void; preferences: Partial<Record<MemberId, TrainingPreferences>>; onChooseAvatar: () => void; member: FamilyMember; personalLogs: WorkoutLog[]; stage: number; player: ReturnType<typeof gameProgress>; day: number; getPlan: (day: number) => WorkoutPlan; nextPlan: WorkoutPlan; plan?: WorkoutPlan; logs: WorkoutLog[]; completed: boolean; onStart: () => void; onNavigate: (page: Page) => void; onPlan: (id: string) => void }) {
  const week = [1, 2, 3, 4, 5, 6, 0]
  return <>
    <div className="welcome-row game-welcome"><div><div className="eyebrow">PLAYER HUB</div><h1>Training hub<span>.</span></h1><p className="lead">Welcome back, {member.name}. Your next quest is ready.</p></div><button className="text-link" onClick={() => onNavigate('Reports')}>Friends & reports <ArrowRight size={16}/></button></div>
    <div className="mobile-daily-links" aria-label="Daily shortcuts">
      <button onClick={() => onMobility('morning')}>Morning Reset</button>
      <button onClick={() => onMobility('evening')}>Evening Unwind</button>
    </div>
    <QuestHero scheduleNotice={scheduleNotice} avatarId={preferences[member.id]?.avatarId ?? null} onChooseAvatar={onChooseAvatar} plan={plan} stage={stage} completed={completed} reward={plan ? availableQuestXp(plan.id, personalLogs, new Date(), plan.kind) : 0} onStart={onStart} onProgress={() => onNavigate('Progress')}/>
    <section className="daily-mobility" aria-label="Daily mobility">
      {(['morning','evening'] as const).map(type => <button key={type} className="next-card" onClick={() => onMobility(type)}>
        <span className="eyebrow">{type === 'morning' ? 'DYNAMIC MOBILITY' : 'STATIC FLEXIBILITY'}</span>
        <strong>{type === 'morning' ? 'Morning Reset' : 'Evening Unwind'}</strong>
        <span>{mobilityHistory.some(h => h.type === type && h.day === localDay()) ? 'Completed today' : type === 'morning' ? '8–12 minutes' : '10–15 minutes'} · Open session</span>
      </button>)}
    </section>
    <p className="daily-status" role="status">Today: {Number(personalLogs.some(l => localDay(new Date(l.completedAt)) === localDay())) + (['morning','evening'] as const).filter(type => mobilityHistory.some(h => h.type === type && h.day === localDay())).length} of 3 activities completed</p>
    <PlayerPanel avatarId={preferences[member.id]?.avatarId} progress={player} weeklyCount={logs.length} weeklyGoal={member.weeklyGoal} onAchievements={() => onNavigate('Achievements')}/>
    <section className="week-section"><SectionTitle overline="THE WEEK AHEAD" title="Your rhythm" action={<button className="text-link" onClick={() => onNavigate('Calendar')}>See calendar <ArrowRight size={16}/></button>}/><div className="week-row">{week.map((weekdayIndex, offset) => { const date = weekStart(new Date()); date.setDate(date.getDate() + offset); const p = getPlan(weekdayIndex); const hasSession = p.exercises.length > 0; const isToday = weekdayIndex === day; return <button key={`${weekdayIndex}-${offset}`} className={`day-cell ${isToday ? 'current' : ''} ${hasSession ? '' : 'rest'}`} onClick={() => hasSession ? onPlan(p.id) : onNavigate('Calendar')}><span className="day-name">{weekday[weekdayIndex]}</span><span className="day-number">{date.getDate()}</span><span className={`day-dot ${hasSession ? p.kind : 'rest-dot'}`}>{hasSession ? <span/> : '·'}</span><span className="day-type">{hasSession ? p.kind === 'strength' ? 'Strength' : p.kind === 'balance' ? 'Balance' : p.kind === 'cardio' ? 'Move' : 'Mobility' : scheduleNotice?.label ?? 'Rest'}</span><span className="day-state">{isToday ? completed ? 'DONE' : hasSession ? 'TODAY' : scheduleNotice ? '' : 'REST' : hasSession && completeInWeek(logs, p.id) ? 'DONE' : ''}</span></button> })}</div></section>
    <AchievementPreview progress={player} onOpen={() => onNavigate('Achievements')}/>
    <section className="lower-grid"><div className="next-card"><div className="section-title compact"><div><div className="eyebrow">UP NEXT</div><h2>{nextPlan.title}</h2></div><span className="next-date">{weekday[(day + 1) % 7]}</span></div><p>{nextPlan.focus}</p><button className="subtle-link" onClick={() => onNavigate('Workouts')}>View your workouts <ArrowRight size={15}/></button></div><div className="family-peek"><div className="section-title compact"><div><div className="eyebrow">PLAYER NETWORK</div><h2>Friends & reports</h2></div><button className="icon-button" onClick={() => onNavigate('Reports')} aria-label="Open reports"><ArrowRight size={17}/></button></div><p>See your friends’ streaks and progress, or connect with a new friend.</p><button className="subtle-link" onClick={() => onNavigate('Reports')}>View reports <ArrowRight size={15}/></button></div></section>
    <div className="safety-note"><Heart size={15}/><span>Move at a pace that feels right. Stop if you feel sharp pain, dizziness, or unusual discomfort.</span></div>
  </>
}
function completeInWeek(logs: WorkoutLog[], id?: string) { return !!id && logs.some((log) => log.workoutId === id) }

function CalendarPage({ getDatePlan, today, day, onStart, complete }: { getDatePlan: (date: Date) => WorkoutPlan; today:Date; day: number; onStart: (id: string) => void; complete: (id: string) => boolean }) {
  const first = new Date(today.getFullYear(), today.getMonth(), 1, 12)
  const offset = first.getDay()
  const daysInMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  const month = today.toLocaleDateString('en-US', { month:'long', year:'numeric' })
  const weekAhead = Array.from({ length: 7 - (day + 6) % 7 }, (_, index) =>
    new Date(today.getFullYear(), today.getMonth(), today.getDate() + index, 12))

  return <div className="calendar-page">
    <div className="welcome-row"><div><h1>Your calendar<span>.</span></h1><p className="lead">See what’s planned for training and recovery.</p></div></div>
    <div className="calendar-layout">
      <section className="month-card" aria-labelledby="calendar-month">
        <h2 id="calendar-month">{month}</h2>
        <div className="month-grid">
          {weekday.map(name => <span className="weekday-label" key={name}>{name}</span>)}
          {Array.from({ length: offset }, (_, index) => <span key={`blank-${index}`} aria-hidden="true"/>)}
          {Array.from({ length: daysInMonth }, (_, index) => {
            const date = new Date(first.getFullYear(), first.getMonth(), index + 1, 12)
            const current = date.getDate() === today.getDate()
            const plan = getDatePlan(date)
            const kind = plan.exercises.length ? (plan.kind === 'strength' ? 'strength' : 'movement')
              : localDay(date) >= localDay(today) && plan.title === 'Rest & recovery' ? 'recovery' : null
            return <div key={index} className={`month-day ${current ? 'selected' : ''}`}>
              <time dateTime={localDay(date)} aria-current={current ? 'date' : undefined}>{date.getDate()}</time>
              {kind && <span className={`calendar-key ${kind}`} aria-hidden="true">{kind === 'strength' ? 'S' : kind === 'movement' ? 'M' : '–'}</span>}
              {kind && <span className="calendar-sr">{plan.title}</span>}
            </div>
          })}
        </div>
        <div className="calendar-legend">
          <span><b className="calendar-key strength" aria-hidden="true">S</b>Strength</span>
          <span><b className="calendar-key movement" aria-hidden="true">M</b>Movement</span>
          <span><b className="calendar-key recovery" aria-hidden="true">–</b>Recovery</span>
        </div>
      </section>
      <section className="agenda-card" aria-labelledby="calendar-agenda">
        <div className="eyebrow">THIS WEEK</div><h2 id="calendar-agenda">Coming up</h2>
        {weekAhead.map(date => {
          const plan = getDatePlan(date)
          const hasSession = plan.exercises.length > 0
          return <div className="agenda-row" key={localDay(date)}>
            <time className="agenda-day" dateTime={localDay(date)}>{weekday[date.getDay()]} <span>{date.getDate()}</span></time>
            <div className="agenda-info"><strong>{plan.title}</strong><small>{hasSession ? `${plan.estimatedMinutes ?? plan.duration} min · ${plan.focus}` : plan.focus}</small></div>
            {hasSession && (complete(plan.id)
              ? <span className="agenda-complete"><Check size={15} aria-hidden="true"/> Done</span>
              : <button className="agenda-play" onClick={() => onStart(plan.id)} aria-label={`Start ${plan.title}`}><Play size={15}/></button>)}
          </div>
        })}
      </section>
    </div>
    <div className="calendar-flex-note"><Footprints size={18}/><span>Missed a session? Pick up with the next planned workout.</span></div>
  </div>
}

function ProfileName({ member, onSave, onDirtyChange }: { member: FamilyMember; onSave: (name: string) => Promise<void>; onDirtyChange: (dirty: boolean) => void }) {
  const [name, setName] = useState(member.name)
  const dirty = name.trim() !== member.name
  useEffect(() => { onDirtyChange(dirty); return () => onDirtyChange(false) }, [dirty, onDirtyChange])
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
    <p role="status">{status || (dirty ? 'Unsaved name change' : 'Name saved')}</p>
  </section>
}
function SettingsPage({ onBackToProgram, section, onSectionChange, training, appearance, member, onSaveName, onNameDirty, logs, reminderEnabled, reminderTime, onReminderEnabled, onReminderTime, onSignOut }: {
  onBackToProgram?: () => void
  section: SettingsSection; onSectionChange: (section: SettingsSection) => void
  training: React.ReactNode; appearance: React.ReactNode; member: FamilyMember; onSaveName: (name: string) => Promise<void>; onNameDirty: (dirty: boolean) => void; logs: WorkoutLog[]
  reminderEnabled: boolean; reminderTime: string; onReminderEnabled: (enabled: boolean) => void; onReminderTime: (time: string) => void
  onSignOut?: () => Promise<void>
}) {
  const panels: Record<SettingsSection, React.ReactNode> = {
    training,
    name: <ProfileName member={member} onSave={onSaveName} onDirtyChange={onNameDirty}/>,
    appearance,
    reminders: <>
      <section className="settings-section reminder-section"><div><h2>Bedtime stretch reminder</h2><p>Fitogether can remind you while it’s open on this device.</p>
        <label className="reminder-control"><input type="checkbox" checked={reminderEnabled} onChange={event => onReminderEnabled(event.target.checked)}/> Turn on daily reminder</label>
        <label className="reminder-time">Reminder time <input type="time" value={reminderTime} onChange={event => onReminderTime(event.target.value)} disabled={!reminderEnabled}/></label>
      </div></section>
      <WorkoutCueSettings/>
    </>,
    account: <section className="settings-section"><h2>Workout history</h2><p>{logs.length} personal sessions recorded. Friends can see summaries in Reports.</p>
      {onSignOut && <button className="secondary-button" onClick={() => void onSignOut()}>Sign out</button>}
    </section>,
  }
  return <div className="settings-hub">
    {onBackToProgram && <button className="program-back" onClick={onBackToProgram}>Back to workout program</button>}
    <div className="welcome-row"><div><h1>Settings & profile<span>.</span></h1><p className="lead">Manage your training and account preferences.</p></div></div>
    <div className="settings-tiles" role="tablist" aria-label="Settings sections">
      {settingsSections.map(({id, label}, index) => <button key={id} type="button" role="tab" id={`settings-tab-${id}`}
        aria-controls={`settings-panel-${id}`} aria-selected={section === id} tabIndex={section === id ? 0 : -1}
        onClick={() => onSectionChange(id)} onKeyDown={event => {
          const count = settingsSections.length
          const destination = { ArrowLeft: (index + count - 1) % count, ArrowRight: (index + 1) % count, Home: 0, End: count - 1 }[event.key]
          if (destination === undefined) return
          event.preventDefault()
          const next = settingsSections[destination]!.id
          onSectionChange(next)
          document.getElementById(`settings-tab-${next}`)?.focus()
        }}>{label}</button>)}
    </div>
    {settingsSections.map(({id}) => <div key={id} className="settings-panel" role="tabpanel" id={`settings-panel-${id}`}
      aria-labelledby={`settings-tab-${id}`} hidden={section !== id} tabIndex={0}>{panels[id]}</div>)}
  </div>
}

export default App
