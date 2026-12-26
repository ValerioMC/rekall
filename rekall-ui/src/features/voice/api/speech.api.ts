import type { SpeechHost } from '@/features/voice/model/speech'

interface NativeSpeech {
  speechVoices: NonNullable<SpeechHost['speechVoices']>
  speak: NonNullable<SpeechHost['speak']>
  silence: NonNullable<SpeechHost['silence']>
  openVoiceSettings: NonNullable<SpeechHost['openVoiceSettings']>
}

export function nativeSpeech(): NativeSpeech | null {
  const host: SpeechHost | undefined = window.rekallDesktop
  if (!host?.speechVoices || !host.speak || !host.silence || !host.openVoiceSettings) return null
  return {
    speechVoices: host.speechVoices,
    speak: host.speak,
    silence: host.silence,
    openVoiceSettings: host.openVoiceSettings
  }
}
