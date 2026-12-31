export const genderOptions = {
  woman: 'Woman',
  man: 'Man',
  nonbinary: 'Nonbinary',
  another: 'Another gender',
  'prefer-not-to-say': 'Prefer not to say',
} as const

export type ProfileGender = keyof typeof genderOptions

export function profileGender(value: unknown): ProfileGender | null {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(genderOptions, value) ? value as ProfileGender : null
}
