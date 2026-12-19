import { publicAsset } from './publicAsset'
export const avatars = [
  { id: 'captain', name: 'Captain', description: 'Dark hair · Indigo', color: '#638de0' },
  { id: 'guardian', name: 'Guardian', description: 'Silver hair · Forest green', color: '#70a77e' },
  { id: 'ranger', name: 'Ranger', description: 'Curly hair · Saffron', color: '#f59b40' },
  { id: 'mystic', name: 'Mystic', description: 'Wavy hair · Plum', color: '#b882b9' },
  { id: 'stride', name: 'Stride', description: 'Short hair · Teal', color: '#49b5ad' },
] as const
export type AvatarId = typeof avatars[number]['id']
const previousIds: Record<string, AvatarId> = {
  'violet-man': 'captain',
  'amber-man': 'guardian',
  'teal-woman': 'ranger',
  'jade-woman': 'mystic',
}
export function isAvatarId(value: unknown): value is AvatarId {
  return avatars.some(avatar => avatar.id === value)
}
export function normalizeAvatarId(value: unknown): AvatarId | null {
  if (isAvatarId(value)) return value
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(previousIds, value) ? previousIds[value]! : null
}
export function getAvatar(id: AvatarId | null | undefined) {
  const avatar = avatars.find(item => item.id === id)
  return avatar ? { ...avatar, src: publicAsset(`avatars/${avatar.id}.webp`), portraitSrc: publicAsset(`avatars/${avatar.id}-portrait.webp`) } : undefined
}
