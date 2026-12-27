import { beforeEach, describe, expect, it } from 'vitest'
import {
  forgetVoiceChoice,
  isAutoSendOn,
  isReadAloudOn,
  ownVoiceChoice,
  readSendingPause,
  readSpeakerId,
  readSpeechSpeed,
  readVoiceLanguage,
  saveAutoSend,
  saveReadAloud,
  saveSendingPause,
  saveSpeakerId,
  saveSpeechSpeed,
  saveVoiceLanguage
} from '@/features/voice/lib/voice-storage'
import type { ProjectId } from '@/model/branded'
import { installStorage } from '../../support/memoryStorage'

const CHOICES = [
  { key: 'rekall.voice.language', read: readVoiceLanguage, preset: 'en-US', save: () => saveVoiceLanguage('it-IT'), stored: 'it-IT', kept: 'it-IT' },
  { key: 'rekall.voice.autoSend', read: isAutoSendOn, preset: false, save: () => saveAutoSend(true), stored: 'on', kept: true },
  { key: 'rekall.voice.pause', read: readSendingPause, preset: '2', save: () => saveSendingPause('1.5'), stored: '1.5', kept: '1.5' },
  { key: 'rekall.voice.readAloud', read: isReadAloudOn, preset: false, save: () => saveReadAloud(true), stored: 'on', kept: true },
  { key: 'rekall.voice.speaker.it-IT', read: () => readSpeakerId('it-IT'), preset: null, save: () => saveSpeakerId('it-IT', 'alice'), stored: 'alice', kept: 'alice' },
  { key: 'rekall.voice.speaker.en-US', read: () => readSpeakerId('en-US'), preset: null, save: () => saveSpeakerId('en-US', 'ava'), stored: 'ava', kept: 'ava' },
  { key: 'rekall.voice.speed', read: readSpeechSpeed, preset: '1', save: () => saveSpeechSpeed('1.2'), stored: '1.2', kept: '1.2' }
] as const

describe('the choices of Talk and dictation', () => {
  let stored: Map<string, string>

  beforeEach(() => {
    stored = installStorage()
  })

  it.each(CHOICES)('reads the default of $key while nothing is stored', ({ read, preset }) => {
    expect(read()).toBe(preset)
  })

  it.each(CHOICES)('keeps $key and reads it back', ({ key, read, save, stored: value, kept }) => {
    expect(save()).toBe(true)

    expect(stored).toEqual(new Map([[key, value]]))
    expect(read()).toBe(kept)
  })

  it.each(CHOICES.filter(({ preset }) => preset !== null))('reads $key as its default when what is stored is not one of its values', ({ key, read, preset }) => {
    stored.set(key, '3.7')

    expect(read()).toBe(preset)
  })

  it.each(CHOICES)('says when the browser refuses to keep $key', ({ read, preset, save }) => {
    installStorage({
      setItem: () => {
        throw new Error('full')
      }
    })

    expect(save()).toBe(false)
    expect(read()).toBe(preset)
  })

  it('stores a switch that is turned off again', () => {
    saveAutoSend(true)
    saveReadAloud(true)
    saveAutoSend(false)
    saveReadAloud(false)

    expect([...stored.values()]).toEqual(['off', 'off'])
    expect(isAutoSendOn() || isReadAloudOn()).toBe(false)
  })
})

describe('the choices a project keeps for itself', () => {
  const PROJECT = 'p-1' as ProjectId
  let stored: Map<string, string>

  beforeEach(() => {
    stored = installStorage()
  })

  it('stores a choice under the key of the project and leaves the application value alone', () => {
    saveVoiceLanguage('it-IT', PROJECT)
    saveSpeakerId('it-IT', 'alice', PROJECT)

    expect(stored).toEqual(
      new Map([
        ['rekall.voice.language.project.p-1', 'it-IT'],
        ['rekall.voice.speaker.it-IT.project.p-1', 'alice']
      ])
    )
    expect(readVoiceLanguage()).toBe('en-US')
    expect(readVoiceLanguage(PROJECT)).toBe('it-IT')
  })

  it('takes each setting it does not set from the application', () => {
    saveSendingPause('3')
    saveSpeechSpeed('1.5', PROJECT)

    expect(readSendingPause(PROJECT)).toBe('3')
    expect(readSpeechSpeed(PROJECT)).toBe('1.5')
  })

  it('lets a switch turned off in the project win over one turned on in the application', () => {
    saveAutoSend(true)
    saveReadAloud(true)
    saveAutoSend(false, PROJECT)
    saveReadAloud(false, PROJECT)

    expect(isAutoSendOn(PROJECT) || isReadAloudOn(PROJECT)).toBe(false)
  })

  it('follows the application again once its own choice is forgotten', () => {
    saveVoiceLanguage('it-IT', PROJECT)

    expect(forgetVoiceChoice('language', PROJECT)).toBe(true)

    expect(ownVoiceChoice('language', PROJECT)).toBeUndefined()
    expect(readVoiceLanguage(PROJECT)).toBe('en-US')
  })

  it('counts a stored value that is not one of the choices as not set', () => {
    saveSendingPause('4')
    stored.set('rekall.voice.pause.project.p-1', '3.7')

    expect(ownVoiceChoice('pause', PROJECT)).toBeUndefined()
    expect(readSendingPause(PROJECT)).toBe('4')
  })

  it('says when the browser refuses to forget a choice', () => {
    installStorage({
      removeItem: () => {
        throw new Error('refused')
      }
    })

    expect(forgetVoiceChoice('language', PROJECT)).toBe(false)
  })
})
