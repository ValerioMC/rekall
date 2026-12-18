export const SETTINGS_SECTIONS = [
  'general',
  'data',
  'profile',
  'sessions',
  'voice',
  'review',
  'time',
  'appearance',
  'keyboard',
  'help',
  'about'
] as const

export type SettingsSection = (typeof SETTINGS_SECTIONS)[number]

export const SETTINGS_SECTION_LABEL: Readonly<Record<SettingsSection, string>> = {
  general: 'General',
  profile: 'Developer profile',
  appearance: 'Appearance',
  review: 'Review and notifications',
  sessions: 'Sessions and run queue',
  voice: 'Voice',
  time: 'Time and usage',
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
  { label: 'Workspace', sections: ['general', 'data'] },
  { label: 'Work', sections: ['profile', 'sessions', 'voice', 'review', 'time'] },
  { label: 'Console', sections: ['appearance', 'keyboard'] },
  { label: 'Reference', sections: ['help', 'about'] }
]

/** Words a section answers to in the tree's search, beyond its own name. */
export const SETTINGS_SECTION_KEYWORDS: Readonly<Record<SettingsSection, string>> = {
  general: 'database folder location sqlite restart storage',
  profile: 'developer profile background stack languages experience learning style explanations plan guide',
  data: 'backups restore export import unused images pictures langfuse traces telemetry',
  sessions: 'provider model effort permissions mcp protections guard claude codex antigravity agy queue terminal chat parallel ceiling',
  voice: 'dictation microphone language speech transcription audio',
  review: 'send back next item advance accept decision confirm notifications notify background claimed alerts',
  time: 'workday goal hours account usage warning percent meter tokens',
  appearance: 'density compact comfortable motion reduced animation text scale size zoom page width theme',
  keyboard: 'shortcuts keys hotkeys keybindings',
  help: 'commands tools rk slash mcp examples context topics',
  about: 'version updates update release'
}

function answersTo(section: SettingsSection, needle: string): boolean {
  return (
    SETTINGS_SECTION_LABEL[section].toLowerCase().includes(needle) ||
    SETTINGS_SECTION_KEYWORDS[section].includes(needle)
  )
}

/** The groups holding a section the needle finds, each with those sections only. */
export function matchingSettingsGroups(needle: string, voiceAvailable: boolean): SettingsGroup[] {
  const sought = needle.trim().toLowerCase()
  return SETTINGS_GROUPS.map((group) => ({
    label: group.label,
    sections: group.sections.filter((section) => (section !== 'voice' || voiceAvailable) && answersTo(section, sought))
  })).filter((group) => group.sections.length > 0)
}

/** The section a path segment names; a missing or unknown one is General. */
export function settingsSectionOf(segment: string | undefined, voiceAvailable: boolean): SettingsSection {
  if (segment === 'voice' && !voiceAvailable) return 'general'
  return SETTINGS_SECTIONS.find((section) => section === segment) ?? 'general'
}
