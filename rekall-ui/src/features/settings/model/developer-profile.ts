/** Who the developer is, as sessions read it to pitch what they explain. Every field is free text, empty when unsaid. */
export interface DeveloperProfile {
  readonly role: string
  readonly familiarWith: string
  readonly learning: string
  readonly preferences: string
}

export const DEVELOPER_ROLE_MAX_CHARACTERS = 200
export const DEVELOPER_SECTION_MAX_CHARACTERS = 2000

export function isDeveloperProfileConfigured(profile: DeveloperProfile | null): boolean {
  if (!profile) return false
  return [profile.role, profile.familiarWith, profile.learning, profile.preferences].some((field) => field.trim().length > 0)
}
