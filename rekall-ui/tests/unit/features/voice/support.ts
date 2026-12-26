import { vi } from 'vitest'
import type { SpeakerVoice, SpeechEvent, Utterance } from '@/features/voice/model/speech'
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

export function installSpeech(voices: Partial<Record<VoiceLanguage, readonly SpeakerVoice[]>> = {}) {
  let receive: ((event: SpeechEvent) => void) | null = null
  const speechVoices = vi.fn(async (language: VoiceLanguage) => voices[language] ?? [])
  const speak = vi.fn(async (_utterance: Utterance, onEvent: (event: SpeechEvent) => void) => {
    receive = onEvent
  })
  const silence = vi.fn(async () => undefined)
  const openVoiceSettings = vi.fn(async () => undefined)
  window.rekallDesktop = { pickFolder: async () => null, ...window.rekallDesktop, speechVoices, speak, silence, openVoiceSettings }
  return { speechVoices, speak, silence, openVoiceSettings, emit: (event: SpeechEvent) => receive?.(event) }
}
