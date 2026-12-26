import type { VoiceLanguage } from '@/features/voice/model/voice'

export type VoiceQuality = 'premium' | 'enhanced' | 'basic'

export interface SpeakerVoice {
  readonly id: string
  readonly name: string
  readonly quality: VoiceQuality
}

export const SPEECH_SPEEDS = [
  { value: '0.8', label: '0.8×' },
  { value: '1', label: '1×' },
  { value: '1.2', label: '1.2×' },
  { value: '1.5', label: '1.5×' }
] as const

export type SpeechSpeed = (typeof SPEECH_SPEEDS)[number]['value']

export const SENDING_PAUSES = ['1', '1.5', '2', '2.5', '3', '4', '5'] as const

export type SendingPause = (typeof SENDING_PAUSES)[number]

export interface Utterance {
  readonly text: string
  readonly language: VoiceLanguage
  readonly voiceId?: string
  readonly speed: SpeechSpeed
}

export interface SentenceToRead {
  readonly reader: string
  readonly id: string
  readonly utterance: Utterance
}

export interface Reading {
  readonly reader: string
  readonly sentenceId: string
  readonly stage: 'asked' | 'started' | 'ended'
}

export interface ReadingFailure {
  readonly reader: string
  readonly text: string
}

export type SpeechEvent =
  | { readonly kind: 'started' | 'finished' | 'silenced' }
  | { readonly kind: 'failed'; readonly text: string }

export interface SpeechHost {
  speechVoices?(language: VoiceLanguage): Promise<readonly SpeakerVoice[]>
  speak?(utterance: Utterance, onEvent: (event: SpeechEvent) => void): Promise<void>
  silence?(): Promise<void>
  openVoiceSettings?(): Promise<void>
}
