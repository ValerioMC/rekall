import type { VoiceHost } from '@/features/voice/model/voice'

interface NativeVoice {
  startVoice: NonNullable<VoiceHost['startVoice']>
  stopVoice: NonNullable<VoiceHost['stopVoice']>
}

export function nativeVoice(): NativeVoice | null {
  const host: VoiceHost | undefined = window.rekallDesktop
  if (!host?.startVoice || !host.stopVoice) return null
  return { startVoice: host.startVoice, stopVoice: host.stopVoice }
}
