import { forgetLaunchChoice, readLaunchChoice, saveLaunchChoice } from '@/common/config/launch-storage'
import { SENDING_PAUSES, SPEECH_SPEEDS, type SendingPause, type SpeechSpeed } from '@/features/voice/model/speech'
import { VOICE_LANGUAGES, type VoiceLanguage } from '@/features/voice/model/voice'
import type { ProjectId } from '@/model/branded'

export type VoiceSwitch = 'on' | 'off'

export interface VoiceChoices {
  readonly language: VoiceLanguage
  readonly autoSend: VoiceSwitch
  readonly pause: SendingPause
  readonly readAloud: VoiceSwitch
  readonly speed: SpeechSpeed
  readonly 'speaker.it-IT': string
  readonly 'speaker.en-US': string
}

export type VoiceSetting = keyof VoiceChoices

type Parsers = { readonly [Setting in VoiceSetting]: (saved: string) => VoiceChoices[Setting] | undefined }

const KEY: Readonly<Record<VoiceSetting, string>> = {
  language: 'rekall.voice.language',
  autoSend: 'rekall.voice.autoSend',
  pause: 'rekall.voice.pause',
  readAloud: 'rekall.voice.readAloud',
  speed: 'rekall.voice.speed',
  'speaker.it-IT': 'rekall.voice.speaker.it-IT',
  'speaker.en-US': 'rekall.voice.speaker.en-US'
}

function oneOf<Value extends string>(values: readonly Value[]): (saved: string) => Value | undefined {
  return (saved) => values.find((value) => value === saved)
}

const PARSE: Parsers = {
  language: oneOf(VOICE_LANGUAGES.map(({ value }) => value)),
  autoSend: oneOf<VoiceSwitch>(['on', 'off']),
  pause: oneOf(SENDING_PAUSES),
  readAloud: oneOf<VoiceSwitch>(['on', 'off']),
  speed: oneOf(SPEECH_SPEEDS.map(({ value }) => value)),
  'speaker.it-IT': (saved) => saved,
  'speaker.en-US': (saved) => saved
}

function keyOf(setting: VoiceSetting, projectId: ProjectId | null): string {
  return projectId === null ? KEY[setting] : `${KEY[setting]}.project.${projectId}`
}

function savedChoice<Setting extends VoiceSetting>(setting: Setting, projectId: ProjectId | null): VoiceChoices[Setting] | undefined {
  const saved = readLaunchChoice(keyOf(setting, projectId))
  return typeof saved === 'string' ? PARSE[setting](saved) : undefined
}

function choiceInForce<Setting extends VoiceSetting>(setting: Setting, projectId: ProjectId | null): VoiceChoices[Setting] | undefined {
  return savedChoice(setting, projectId) ?? savedChoice(setting, null)
}

export function ownVoiceChoice<Setting extends VoiceSetting>(setting: Setting, projectId: ProjectId): VoiceChoices[Setting] | undefined {
  return savedChoice(setting, projectId)
}

export function saveVoiceChoice<Setting extends VoiceSetting>(
  setting: Setting,
  choice: VoiceChoices[Setting],
  projectId: ProjectId | null
): boolean {
  return saveLaunchChoice(keyOf(setting, projectId), choice)
}

export function forgetVoiceChoice(setting: VoiceSetting, projectId: ProjectId): boolean {
  return forgetLaunchChoice(keyOf(setting, projectId))
}

export function readVoiceLanguage(projectId: ProjectId | null = null): VoiceLanguage {
  return choiceInForce('language', projectId) ?? 'en-US'
}

export function saveVoiceLanguage(language: VoiceLanguage, projectId: ProjectId | null = null): boolean {
  return saveVoiceChoice('language', language, projectId)
}

export function isAutoSendOn(projectId: ProjectId | null = null): boolean {
  return choiceInForce('autoSend', projectId) === 'on'
}

export function saveAutoSend(on: boolean, projectId: ProjectId | null = null): boolean {
  return saveVoiceChoice('autoSend', on ? 'on' : 'off', projectId)
}

export function readSendingPause(projectId: ProjectId | null = null): SendingPause {
  return choiceInForce('pause', projectId) ?? '2'
}

export function saveSendingPause(pause: SendingPause, projectId: ProjectId | null = null): boolean {
  return saveVoiceChoice('pause', pause, projectId)
}

export function isReadAloudOn(projectId: ProjectId | null = null): boolean {
  return choiceInForce('readAloud', projectId) === 'on'
}

export function saveReadAloud(on: boolean, projectId: ProjectId | null = null): boolean {
  return saveVoiceChoice('readAloud', on ? 'on' : 'off', projectId)
}

export function readSpeakerId(language: VoiceLanguage, projectId: ProjectId | null = null): string | null {
  return choiceInForce(`speaker.${language}`, projectId) ?? null
}

export function saveSpeakerId(language: VoiceLanguage, voiceId: string, projectId: ProjectId | null = null): boolean {
  return saveVoiceChoice(`speaker.${language}`, voiceId, projectId)
}

export function readSpeechSpeed(projectId: ProjectId | null = null): SpeechSpeed {
  return choiceInForce('speed', projectId) ?? '1'
}

export function saveSpeechSpeed(speed: SpeechSpeed, projectId: ProjectId | null = null): boolean {
  return saveVoiceChoice('speed', speed, projectId)
}
