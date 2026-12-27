export const VOICE_LANGUAGES = [
  { value: 'it-IT', label: 'Italiano (Italia)' },
  { value: 'en-US', label: 'English (US)' }
] as const

export type VoiceLanguage = (typeof VOICE_LANGUAGES)[number]['value']

export const LANGUAGE_OWN_NAME: Readonly<Record<VoiceLanguage, string>> = { 'it-IT': 'Italiano', 'en-US': 'English' }

export const LANGUAGE_CODE: Readonly<Record<VoiceLanguage, string>> = { 'it-IT': 'IT', 'en-US': 'EN' }

export const LANGUAGE_NAME: Readonly<Record<VoiceLanguage, string>> = { 'it-IT': 'Italian', 'en-US': 'English' }

export type VoiceLevel = 'still' | 'starting' | 'live' | 'resting' | 'warn' | 'settling'

export const QUIET_ARRIVES_AFTER_MS = 250

export type VoiceEvent =
  | { kind: 'downloading' | 'listening' | 'speaking' | 'quiet' | 'finished' }
  | { kind: 'provisional' | 'final' | 'failed'; text: string }

export interface DictationDestination {
  readonly name: string
  write(text: string): void
}

export interface VoiceHost {
  startVoice?(language: VoiceLanguage, onEvent: (event: VoiceEvent) => void): Promise<void>
  restVoice?(resting: boolean): Promise<void>
  stopVoice?(): Promise<void>
}
