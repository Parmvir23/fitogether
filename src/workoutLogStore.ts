import { members, type MemberId, type PerformanceEntry, type WorkoutLog } from './domain'
import { supabase } from './lib/supabase'
import { isWorkoutExecution } from './workoutPerformance'

const storageKey = 'fitogether-logs'
type StoredLog = {
  id?: unknown; member_key?: unknown; workout_id?: unknown; completed_at?: unknown
  workout_kind?: WorkoutLog['workoutKind']; rpe?: number | null; discomfort?: boolean
  exercise_ids?: unknown; performance?: unknown; program_id?: string; program_version?: number; execution?: unknown
}
export function fromCloudLog(row: StoredLog): WorkoutLog | undefined {
  if (!members.some(member => member.id === row.member_key) || typeof row.id !== 'string' ||
    typeof row.workout_id !== 'string' || typeof row.completed_at !== 'string') return
  const execution = isWorkoutExecution(row.execution) ? row.execution : undefined
  return {id:row.id,memberId:row.member_key as MemberId,workoutId:row.workout_id,completedAt:row.completed_at,
    workoutKind:row.workout_kind ?? undefined,sessionType:execution?.plan.sessionType,rpe:row.rpe ?? undefined,
    discomfort:row.discomfort,exerciseIds:Array.isArray(row.exercise_ids) ? row.exercise_ids as string[] : [],
    performance:Array.isArray(row.performance) ? row.performance as PerformanceEntry[] : [],
    programId:row.program_id ?? undefined,programVersion:row.program_version ?? undefined,execution}
}

export function readLocalLogs(): WorkoutLog[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
    return Array.isArray(raw) ? raw.filter((row): row is WorkoutLog =>
      !!row && typeof row.id === 'string' && typeof row.workoutId === 'string' && typeof row.completedAt === 'string' &&
      members.some(member => member.id === row.memberId)) : []
  } catch { return [] }
}
export async function saveLocalLog(record: WorkoutLog) {
  const save = () => {
    const logs = readLocalLogs()
    const existing = logs.find(row => row.memberId === record.memberId && row.workoutId === record.workoutId)
    if (existing) return {record:existing,created:false}
    localStorage.setItem(storageKey,JSON.stringify([...logs,record]))
    return {record,created:true}
  }
  return navigator.locks ? navigator.locks.request(storageKey,save) : save()
}

export async function saveCloudLog(record: WorkoutLog, identity: {familyId: string; memberKey: string; accountId: string}) {
  const client = supabase
  if (!client || record.memberId !== identity.memberKey) throw new Error('Sign in to your own profile.')
  const {data:{user},error:authError} = await client.auth.getUser()
  if (authError || !user || user.id !== identity.accountId) throw new Error('Sign in again to save your workout.')
  const findSaved = async () => {
    const {data,error} = await client.from('workout_logs').select('*').eq('created_by',user.id)
      .eq('family_id',identity.familyId).eq('member_key',identity.memberKey).eq('workout_id',record.workoutId)
      .order('completed_at',{ascending:true}).limit(1).maybeSingle()
    if (error) throw new Error(error.message)
    return data ? fromCloudLog(data) : undefined
  }
  const existing = await findSaved()
  if (existing) return {record:existing,created:false}
  const {error} = await client.from('workout_logs').insert({
    id:record.id,created_by:user.id,family_id:identity.familyId,member_key:identity.memberKey,workout_id:record.workoutId,
    workout_kind:record.workoutKind,completed_at:record.completedAt,rpe:record.rpe ?? null,discomfort:record.discomfort ?? false,
    exercise_ids:record.exerciseIds,program_id:record.programId ?? null,program_version:record.programVersion ?? null,execution:record.execution,
  })
  if (error?.code === '23505') {
    const saved = await findSaved()
    if (saved) return {record:saved,created:false}
  }
  if (error) throw new Error(error.code === 'PGRST204' ? 'Apply the workout performance migration to save this session. Your draft is on this device.' : error.message)
  return {record,created:true}
}
