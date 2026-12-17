import type { SessionProvider } from '@/features/claude/model/session-provider'

export const VOICE_LANGUAGES = ['auto', 'it', 'en', 'es', 'fr', 'de', 'pt'] as const

export type VoiceLanguage = (typeof VOICE_LANGUAGES)[number]

export type VoiceMode = 'direct_audio' | 'local_asr_with_refinement'

export type VoiceUnavailableReason = 'account_unavailable' | 'local_prerequisite_missing'

export interface VoiceModelOption {
  readonly id: string
  readonly displayName: string
}

export interface VoiceEffortOption {
  readonly id: string
  readonly label: string
}

export interface VoiceLanguageOption {
  readonly code: VoiceLanguage
  readonly label: string
}

export interface LocalAsrStatus {
  readonly binaryFound: boolean
  readonly modelName: string | null
  readonly expectedModelDir: string
  readonly installHint: string
}

export interface VoiceOptions {
  readonly provider: SessionProvider
  readonly mode: VoiceMode
  readonly available: boolean
  readonly unavailableReason: VoiceUnavailableReason | null
  readonly unavailableMessage: string | null
  readonly models: readonly VoiceModelOption[]
  readonly selectedModel: string | null
  readonly efforts: readonly VoiceEffortOption[]
  readonly defaultEffort: string | null
  readonly languages: readonly VoiceLanguageOption[]
  readonly localAsr: LocalAsrStatus | null
}

export interface VoiceSelection {
  readonly provider: SessionProvider | null
  readonly model: string | null
  readonly effort: string | null
  readonly language: VoiceLanguage
}

export interface VoiceSessionInfo {
  readonly sessionId: string
  readonly provider: SessionProvider
  readonly mode: VoiceMode
  readonly language: VoiceLanguage
}

export interface VoiceChunkResult {
  readonly text: string
  readonly detectedLanguage: VoiceLanguage | null
  readonly sequence: number
}

export interface VoiceFinishResult {
  readonly text: string
  readonly detectedLanguage: VoiceLanguage | null
  readonly formattingApplied?: boolean
}

export const DEFAULT_VOICE_LANGUAGE_OPTIONS: readonly VoiceLanguageOption[] = [
  { code: 'auto', label: 'Auto (detect and lock language)' },
  { code: 'it', label: 'Italiano' },
  { code: 'en', label: 'English' },
  { code: 'es', label: 'Español' },
  { code: 'fr', label: 'Français' },
  { code: 'de', label: 'Deutsch' },
  { code: 'pt', label: 'Português' }
]

export function voiceLanguageOptionLabel(option: VoiceLanguageOption): string {
  return option.code === 'auto' ? 'Auto (detect and lock language)' : option.label
}

export function voiceLanguageBadge(selected: VoiceLanguage, detected: VoiceLanguage | null): string {
  if (selected === 'auto') {
    return detected && detected !== 'auto' ? `${detected.toUpperCase()} · Auto` : 'Auto'
  }
  return selected.toUpperCase()
}

export function pickPreferredEffort(
  efforts: readonly VoiceEffortOption[],
  currentEffort: string | null,
  defaultEffort: string | null
): string | null {
  if (efforts.length === 0) return null
  if (currentEffort && efforts.some((item) => item.id === currentEffort)) return currentEffort
  const low = efforts.find((item) => item.id.toLowerCase() === 'low')
  if (low) return low.id
  if (defaultEffort && efforts.some((item) => item.id === defaultEffort)) return defaultEffort
  return efforts[0]?.id ?? null
}
