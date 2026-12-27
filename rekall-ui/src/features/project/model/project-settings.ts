export type SettingsPane = 'general' | 'repository' | 'taskManager' | 'claims' | 'knowledge' | 'talk'

export interface SettingsPaneEntry {
  readonly pane: SettingsPane
  readonly label: string
  readonly summary: string
}

export const SETTINGS_PANES: readonly SettingsPaneEntry[] = [
  { pane: 'general', label: 'General', summary: 'Name, anchor, company, status, icon, delete' },
  { pane: 'repository', label: 'Repository', summary: 'Folder, main branch and commit on claim' },
  { pane: 'taskManager', label: 'Task manager', summary: 'Where the tasks are written' },
  { pane: 'claims', label: 'Claims', summary: 'What a claim has to pass and who approves it' },
  { pane: 'knowledge', label: 'Knowledge', summary: 'What sessions propose and what waits for you' },
  { pane: 'talk', label: 'Talk and dictation', summary: 'Language, reading aloud and sending' }
]

export function settingsPanesOf(voiceAvailable: boolean): readonly SettingsPaneEntry[] {
  return SETTINGS_PANES.filter(({ pane }) => voiceAvailable || pane !== 'talk')
}

export function settingsPaneOf(segment: string | undefined, voiceAvailable: boolean): SettingsPane {
  return settingsPanesOf(voiceAvailable).find(({ pane }) => pane === segment)?.pane ?? 'general'
}
