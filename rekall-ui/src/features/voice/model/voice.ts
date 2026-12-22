export const VOICE_LANGUAGES = [
  { value: 'it-IT', label: 'Italiano (Italia)' },
  { value: 'en-US', label: 'English (US)' }
] as const

export type VoiceLanguage = (typeof VOICE_LANGUAGES)[number]['value']

export type VoiceLevel = 'still' | 'starting' | 'live' | 'warn' | 'settling'

export type VoiceEvent =
  | { kind: 'downloading' | 'listening' | 'finished' }
  | { kind: 'provisional' | 'final' | 'failed'; text: string }

export interface DictationDestination {
  readonly name: string
  write(text: string): void
}

export interface VoiceHost {
  startVoice?(language: VoiceLanguage, onEvent: (event: VoiceEvent) => void): Promise<void>
  stopVoice?(): Promise<void>
}
