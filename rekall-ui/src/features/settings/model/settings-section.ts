export const SETTINGS_SECTIONS = [
  'sessions',
  'talk',
  'profile',
  'protections',
  'traces',
  'appearance',
  'review',
  'time',
  'keyboard',
  'database',
  'backups',
  'images',
  'help',
  'about'
] as const

export type SettingsSection = (typeof SETTINGS_SECTIONS)[number]

export const SETTINGS_SECTION_LABEL: Readonly<Record<SettingsSection, string>> = {
  sessions: 'Providers and models',
  talk: 'Talk and dictation',
  profile: 'Developer profile',
  protections: 'Protections',
  traces: 'Langfuse traces',
  appearance: 'Appearance',
  review: 'Review and notifications',
  time: 'Time and usage',
  keyboard: 'Keyboard',
  database: 'Database',
  backups: 'Backups',
  images: 'Unused images',
  help: 'Help',
  about: 'About'
}

export const SETTINGS_SECTION_LINE: Readonly<Record<SettingsSection, string | null>> = {
  sessions: 'Which assistant runs your sessions, with which model and permissions.',
  talk: 'Speak to a session and hear it answer. Dictation types what you say into any field.',
  profile: 'What a session knows about you when it explains something.',
  protections: 'What Rekall stops a session from doing on its own.',
  traces: 'A record of every Claude Code prompt, sent to a Langfuse you run.',
  appearance: 'How the console looks on this machine.',
  review: 'What asks you to confirm, and what tells you that work is ready.',
  time: 'The goal and the limit that the time report and the usage meters are drawn against.',
  keyboard: 'Shortcuts are bare keys, and ignored while a field has focus.',
  database: 'The folder that holds every company, project, task and note.',
  backups: 'Copies of the database to go back to, here or on another machine.',
  images: 'Free the space of pictures that no text shows any more.',
  help: null,
  about: null
}

export interface SettingsGroup {
  readonly label: string
  readonly sections: readonly SettingsSection[]
}

export const SETTINGS_GROUPS: readonly SettingsGroup[] = [
  { label: 'Sessions', sections: ['sessions', 'talk', 'profile', 'protections', 'traces'] },
  { label: 'Console', sections: ['appearance', 'review', 'time', 'keyboard'] },
  { label: 'Data', sections: ['database', 'backups', 'images'] },
  { label: 'Reference', sections: ['help', 'about'] }
]

export const SETTINGS_SECTION_KEYWORDS: Readonly<Record<SettingsSection, string>> = {
  sessions: 'provider model effort permissions mcp claude codex antigravity agy queue terminal chat parallel ceiling',
  talk: 'voice dictation microphone language speech transcription audio pause send read aloud speed sample',
  profile: 'developer profile background stack languages experience learning style explanations plan guide',
  protections: 'guard',
  traces: 'langfuse traces telemetry',
  appearance: 'density compact comfortable motion reduced animation text scale size zoom page width theme',
  review: 'send back next item advance accept decision confirm notifications notify background claimed alerts',
  time: 'workday goal hours account usage warning percent meter tokens',
  keyboard: 'shortcuts keys hotkeys keybindings',
  database: 'database folder location sqlite restart storage',
  backups: 'backups restore export import',
  images: 'unused images pictures',
  help: 'commands tools rk slash mcp examples context topics',
  about: 'version updates update release'
}

const FIRST_SECTION: SettingsSection = 'sessions'

const SECTION_AT_FORMER_ADDRESS: ReadonlyMap<string, SettingsSection> = new Map([
  ['general', 'database'],
  ['data', 'backups'],
  ['voice', 'talk']
])

function answersTo(section: SettingsSection, needle: string): boolean {
  return (
    SETTINGS_SECTION_LABEL[section].toLowerCase().includes(needle) ||
    SETTINGS_SECTION_KEYWORDS[section].includes(needle)
  )
}

function isListed(section: SettingsSection, voiceAvailable: boolean): boolean {
  return section !== 'talk' || voiceAvailable
}

export function matchingSettingsGroups(needle: string, voiceAvailable: boolean): SettingsGroup[] {
  const sought = needle.trim().toLowerCase()
  return SETTINGS_GROUPS.map((group) => ({
    label: group.label,
    sections: group.sections.filter((section) => isListed(section, voiceAvailable) && answersTo(section, sought))
  })).filter((group) => group.sections.length > 0)
}

export function settingsSectionOf(segment: string | undefined, voiceAvailable: boolean): SettingsSection {
  if (segment === undefined) return FIRST_SECTION
  const named = SETTINGS_SECTIONS.find((section) => section === segment) ?? SECTION_AT_FORMER_ADDRESS.get(segment)
  return named && isListed(named, voiceAvailable) ? named : FIRST_SECTION
}
