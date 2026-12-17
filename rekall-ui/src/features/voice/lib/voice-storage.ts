import { readLaunchChoice, saveLaunchChoice } from '@/common/config/launch-storage'
import { SESSION_PROVIDERS, type SessionProvider } from '@/features/claude/model/session-provider'
import { VOICE_LANGUAGES, type VoiceLanguage, type VoiceSelection } from '@/features/voice/model/voice'

export const VOICE_PREFERENCE_KEY = 'rekall.voice.selection'

const DEFAULT_SELECTION: VoiceSelection = {
  provider: null,
  model: null,
  effort: null,
  language: 'auto'
}

function parseProvider(value: unknown): SessionProvider | null {
  return typeof value === 'string' && SESSION_PROVIDERS.includes(value as SessionProvider)
    ? (value as SessionProvider)
    : null
}

function parseLanguage(value: unknown): VoiceLanguage {
  return typeof value === 'string' && VOICE_LANGUAGES.includes(value as VoiceLanguage)
    ? (value as VoiceLanguage)
    : 'auto'
}

function parseOptionalString(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

export function readVoiceSelection(): VoiceSelection {
  const raw = readLaunchChoice(VOICE_PREFERENCE_KEY)
  if (!raw) return { ...DEFAULT_SELECTION }
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_SELECTION }
    const record = parsed as Record<string, unknown>
    const provider = parseProvider(record.provider)
    const language = parseLanguage(record.language)
    if (!provider) {
      return { provider: null, model: null, effort: null, language }
    }
    return {
      provider,
      model: parseOptionalString(record.model),
      effort: parseOptionalString(record.effort),
      language
    }
  } catch {
    return { ...DEFAULT_SELECTION }
  }
}

export function saveVoiceSelection(selection: VoiceSelection): boolean {
  const normalized: VoiceSelection = selection.provider
    ? {
        provider: selection.provider,
        model: parseOptionalString(selection.model),
        effort: parseOptionalString(selection.effort),
        language: parseLanguage(selection.language)
      }
    : {
        provider: null,
        model: null,
        effort: null,
        language: parseLanguage(selection.language)
      }
  return saveLaunchChoice(VOICE_PREFERENCE_KEY, JSON.stringify(normalized))
}
