import { vi } from 'vitest'
import type { VoiceEvent, VoiceLanguage } from '@/features/voice/model/voice'

export function installVoice() {
  let receive: ((event: VoiceEvent) => void) | null = null
  const startVoice = vi.fn(async (_language: VoiceLanguage, onEvent: (event: VoiceEvent) => void) => {
    receive = onEvent
  })
  const restVoice = vi.fn<(resting: boolean) => Promise<void>>(async () => undefined)
  const stopVoice = vi.fn(async () => undefined)
  window.rekallDesktop = { pickFolder: async () => null, startVoice, restVoice, stopVoice }
  return { startVoice, restVoice, stopVoice, emit: (event: VoiceEvent) => receive?.(event) }
}
