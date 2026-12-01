export const SETTINGS_SECTIONS = [
  'general',
  'connections',
  'data',
  'sessions',
  'review',
  'time',
  'notifications',
  'appearance',
  'keyboard',
  'help',
  'about'
] as const

export type SettingsSection = (typeof SETTINGS_SECTIONS)[number]

export const SETTINGS_SECTION_LABEL: Readonly<Record<SettingsSection, string>> = {
  general: 'General',
  appearance: 'Appearance',
  review: 'Review',
  sessions: 'Sessions and run queue',
  notifications: 'Notifications',
  time: 'Time and usage',
  connections: 'Connections',
  data: 'Data and backup',
  keyboard: 'Keyboard',
  help: 'Help',
  about: 'About'
}

export interface SettingsGroup {
  readonly label: string
  readonly sections: readonly SettingsSection[]
}

export const SETTINGS_GROUPS: readonly SettingsGroup[] = [
  { label: 'Workspace', sections: ['general', 'connections', 'data'] },
  { label: 'Work', sections: ['sessions', 'review', 'time', 'notifications'] },
  { label: 'Console', sections: ['appearance', 'keyboard'] },
  { label: 'Reference', sections: ['help', 'about'] }
]

/** Words a section answers to in the tree's search, beyond its own name. */
export const SETTINGS_SECTION_KEYWORDS: Readonly<Record<SettingsSection, string>> = {
  general: 'database folder',
  connections: 'accounts servers credentials',
  data: 'backups restore unused images langfuse traces',
  sessions: 'provider model effort permissions mcp protections claude codex antigravity agy queue terminal',
  review: 'send back next item',
  time: 'workday goal account usage warning',
  notifications: 'background claimed',
  appearance: 'density motion text scale page width',
  keyboard: 'shortcuts',
  help: 'commands tools rk',
  about: 'version updates'
}

function answersTo(section: SettingsSection, needle: string): boolean {
  return (
    SETTINGS_SECTION_LABEL[section].toLowerCase().includes(needle) ||
    SETTINGS_SECTION_KEYWORDS[section].includes(needle)
  )
}

/** The groups holding a section the needle finds, each with those sections only. */
export function matchingSettingsGroups(needle: string): SettingsGroup[] {
  const sought = needle.trim().toLowerCase()
  return SETTINGS_GROUPS.map((group) => ({
    label: group.label,
    sections: group.sections.filter((section) => answersTo(section, sought))
  })).filter((group) => group.sections.length > 0)
}

/** The section a path segment names; a missing or unknown one is General. */
export function settingsSectionOf(segment: string | undefined): SettingsSection {
  return SETTINGS_SECTIONS.find((section) => section === segment) ?? 'general'
}
