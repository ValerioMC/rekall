import { nativeSpeech } from '@/features/voice/api/speech.api'
import type { VoiceHost } from '@/features/voice/model/voice'

interface NativeVoice {
  startVoice: NonNullable<VoiceHost['startVoice']>
  restVoice: NonNullable<VoiceHost['restVoice']>
  stopVoice: NonNullable<VoiceHost['stopVoice']>
}

export function nativeVoice(): NativeVoice | null {
  const host: VoiceHost | undefined = window.rekallDesktop
  if (!host?.startVoice || !host.restVoice || !host.stopVoice) return null
  return { startVoice: host.startVoice, restVoice: host.restVoice, stopVoice: host.stopVoice }
}

export function canDictateOrSpeak(): boolean {
  return nativeVoice() !== null || nativeSpeech() !== null
}
