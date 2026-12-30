import records from './catalog.json'
import { exerciseDetails } from './exerciseDetails'
import type { Exercise } from './domain'
import type { Movement } from './training'

type RecordData = Omit<(typeof records)[number], 'local' | 'demo' | 'unilateral' | 'aliases' | 'movementPattern' | 'difficulty' | 'trackingType' | 'sources' | 'guidanceSource'>
export type CatalogSource = { provider: string; id: string; role: 'illustration' | 'animation' | 'guidance'; revision: string | null; license: string | null; licenseFile: string | null }
export type GuidanceSource = { provider: 'fitogether'; id: string } | null
export type CatalogItem = RecordData & {
  aliases: string[]
  unilateral: boolean | null
  local: Movement | null
  demonstration?: Exercise['demonstration']
  difficulty: string | null
  movementPattern: string | null
  trackingUnit: Exercise['trackingUnit'] | null
  trackingType: Exercise['trackingUnit'] | null
  sources: CatalogSource[]
  guidanceSource: GuidanceSource
  goals: string[]
  progressions: string[]
  regressions: string[]
}

// Only the editorial input has workout fields. Imported records never inherit
// the legacy beginner rating, generic coaching text or default prescription.
export const catalog: CatalogItem[] = records.map(({ local: seed, demo, ...row }) => {
  const local = seed as Movement | null
  const demonstration = demo ? { id: demo as NonNullable<Exercise['demonstration']>['id'] } : undefined
  const details = local ? exerciseDetails(local, local.pattern, row.difficulty as Parameters<typeof exerciseDetails>[2]) : null
  if (local && details) {
    local.details = details
    local.demonstration = demonstration
  }
  return {
    ...row, local, demonstration,
    sources: row.sources as CatalogSource[], guidanceSource: row.guidanceSource as GuidanceSource,
    aliases: [...new Set([...row.aliases, ...details?.aliases ?? []])],
    primary: row.primary.length ? row.primary : details?.primaryMuscles ?? [],
    secondary: row.primary.length ? row.secondary : details?.secondaryMuscles ?? [],
    movementPattern: row.movementPattern ?? null, difficulty: row.difficulty ?? null,
    trackingUnit: local?.trackingUnit ?? null, trackingType: (local?.trackingUnit as Exercise['trackingUnit'] | undefined) ?? null,
    unilateral: row.unilateral ?? details?.unilateral ?? null,
    goals: details?.objectives ?? [], progressions: details?.progressions ?? [], regressions: details?.regressions ?? [],
  }
})

export const catalogById = new Map(catalog.map(item => [item.id, item]))
export const workoutMovements = catalog.flatMap(item => item.eligible && item.local ? [item.local] : [])
export const localGuides = catalog.flatMap(item => item.local ? [item.local] : [])
