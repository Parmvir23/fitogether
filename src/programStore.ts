import type { MemberId } from './domain'
import { isTrainingProgram, type TrainingProgram } from './trainingProgram'

export function localProgramKey(memberId: MemberId) { return `fitogether-programs-v1:${memberId}` }
export function readLocalPrograms(memberId: MemberId): TrainingProgram[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(localProgramKey(memberId)) ?? '[]')
    return Array.isArray(value) ? value.filter(isTrainingProgram) : []
  } catch { return [] }
}
export function writeLocalPrograms(memberId: MemberId, programs: TrainingProgram[]) {
  localStorage.setItem(localProgramKey(memberId), JSON.stringify(programs))
}
export function saveLocalDraft(memberId: MemberId, program: TrainingProgram) {
  const saved = readLocalPrograms(memberId)
  if (saved.some(item => item.id === program.id && item.status !== 'draft')) throw new Error('A previously active program cannot be overwritten.')
  const next = saved.filter(item => item.id !== program.id && item.status !== 'draft')
  writeLocalPrograms(memberId, [...next, { ...program, status:'draft' }])
  return readLocalPrograms(memberId)
}
export function activateLocalProgram(memberId: MemberId, id: string) {
  const saved = readLocalPrograms(memberId)
  if (!saved.some(program => program.id === id && program.status === 'draft')) throw new Error('This draft is no longer available. Regenerate it and try again.')
  const next = saved.map(program => program.id === id ? { ...program, status:'active' as const, activatedAt:new Date().toISOString() } : program.status === 'active' ? { ...program, status:'archived' as const } : program)
  writeLocalPrograms(memberId, next)
  return next
}


export function publishLocalRevision(memberId: MemberId, baseId: string, revision: TrainingProgram) {
  const saved = readLocalPrograms(memberId)
  const active = saved.find(program => program.status === 'active')
  if (active?.id === revision.id && active.revision?.parentId === baseId) return saved
  if (active?.id !== baseId || revision.revision?.parentId !== baseId || revision.version !== active.version+1) {
    throw new Error('The active program changed. Reload before applying a review.')
  }
  if (saved.some(program => program.id === revision.id)) throw new Error('This revision already exists.')
  const next = [...saved.map(program => program.id === baseId ? {...program,status:'archived' as const} : program),{...revision,status:'active' as const,activatedAt:new Date().toISOString()}]
  writeLocalPrograms(memberId,next)
  return next
}
