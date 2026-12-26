import { readLaunchChoice, saveLaunchChoice } from '@/common/config/launch-storage'
import { SENDING_PAUSES, SPEECH_SPEEDS, type SendingPause, type SpeechSpeed } from '@/features/voice/model/speech'
import { VOICE_LANGUAGES, type VoiceLanguage } from '@/features/voice/model/voice'

const LANGUAGE_KEY = 'rekall.voice.language'
const AUTO_SEND_KEY = 'rekall.voice.autoSend'
const PAUSE_KEY = 'rekall.voice.pause'
const READ_ALOUD_KEY = 'rekall.voice.readAloud'
const SPEED_KEY = 'rekall.voice.speed'
const SPEAKER_KEY: Readonly<Record<VoiceLanguage, string>> = {
  'it-IT': 'rekall.voice.speaker.it-IT',
  'en-US': 'rekall.voice.speaker.en-US'
}

function valuesOf<Value extends string>(options: readonly { readonly value: Value }[]): Value[] {
  return options.map(({ value }) => value)
}

function readOneOf<Value extends string>(key: string, values: readonly Value[], fallback: Value): Value {
  const saved = readLaunchChoice(key)
  return values.find((value) => value === saved) ?? fallback
}

function isOn(key: string): boolean {
  return readLaunchChoice(key) === 'on'
}

function saveSwitch(key: string, on: boolean): boolean {
  return saveLaunchChoice(key, on ? 'on' : 'off')
}

export function readVoiceLanguage(): VoiceLanguage {
  return readOneOf(LANGUAGE_KEY, valuesOf(VOICE_LANGUAGES), 'en-US')
}

export function saveVoiceLanguage(language: VoiceLanguage): boolean {
  return saveLaunchChoice(LANGUAGE_KEY, language)
}

export function isAutoSendOn(): boolean {
  return isOn(AUTO_SEND_KEY)
}

export function saveAutoSend(on: boolean): boolean {
  return saveSwitch(AUTO_SEND_KEY, on)
}

export function readSendingPause(): SendingPause {
  return readOneOf(PAUSE_KEY, SENDING_PAUSES, '2')
}

export function saveSendingPause(pause: SendingPause): boolean {
  return saveLaunchChoice(PAUSE_KEY, pause)
}

export function isReadAloudOn(): boolean {
  return isOn(READ_ALOUD_KEY)
}

export function saveReadAloud(on: boolean): boolean {
  return saveSwitch(READ_ALOUD_KEY, on)
}

export function readSpeakerId(language: VoiceLanguage): string | null {
  return readLaunchChoice(SPEAKER_KEY[language]) ?? null
}

export function saveSpeakerId(language: VoiceLanguage, voiceId: string): boolean {
  return saveLaunchChoice(SPEAKER_KEY[language], voiceId)
}

export function readSpeechSpeed(): SpeechSpeed {
  return readOneOf(SPEED_KEY, valuesOf(SPEECH_SPEEDS), '1')
}

export function saveSpeechSpeed(speed: SpeechSpeed): boolean {
  return saveLaunchChoice(SPEED_KEY, speed)
}
