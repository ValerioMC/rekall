import { readLaunchChoice, saveLaunchChoice } from '@/common/config/launch-storage'
import { VOICE_LANGUAGES, type VoiceLanguage } from '@/features/voice/model/voice'

const LANGUAGE_KEY = 'rekall.voice.language'

export function readVoiceLanguage(): VoiceLanguage {
  const saved = readLaunchChoice(LANGUAGE_KEY)
  return VOICE_LANGUAGES.find(({ value }) => value === saved)?.value ?? 'en-US'
}

export function saveVoiceLanguage(language: VoiceLanguage): boolean {
  return saveLaunchChoice(LANGUAGE_KEY, language)
}
