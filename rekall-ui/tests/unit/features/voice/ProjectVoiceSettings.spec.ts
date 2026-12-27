import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { enableAutoUnmount, flushPromises, mount, RouterLinkStub, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import ProjectVoiceSettings from '@/features/voice/components/ProjectVoiceSettings.vue'
import {
  ownVoiceChoice,
  saveAutoSend,
  saveReadAloud,
  saveSpeakerId,
  saveVoiceLanguage
} from '@/features/voice/lib/voice-storage'
import type { SpeakerVoice } from '@/features/voice/model/speech'
import { useDictationStore } from '@/features/voice/store/dictation.store'
import type { ProjectId } from '@/model/branded'
import { installStorage } from '../../support/memoryStorage'
import { installSpeech, installVoice } from './support'

const PROJECT = 'p-1' as ProjectId
const AVA: SpeakerVoice = { id: 'ava', name: 'Ava', quality: 'premium' }
const EVAN: SpeakerVoice = { id: 'evan', name: 'Evan', quality: 'enhanced' }
const ALICE: SpeakerVoice = { id: 'alice', name: 'Alice', quality: 'enhanced' }
const VOICES = { 'en-US': [AVA, EVAN], 'it-IT': [ALICE] }

async function openPane(): Promise<VueWrapper> {
  const pane = mount(ProjectVoiceSettings, {
    props: { projectId: PROJECT, projectName: 'CFA Pure' },
    global: { stubs: { RouterLink: RouterLinkStub } }
  })
  await flushPromises()
  return pane
}

type Row = ReturnType<VueWrapper['get']>

function rowOf(pane: VueWrapper, setting: string): Row {
  return pane.get(`[data-testid="project-voice-${setting}"]`)
}

function keysOf(row: Row): string[] {
  return row.findAll('[role="group"] button').map((key) => key.text())
}

function pressedIn(row: Row): string {
  return row.get('[aria-pressed="true"]').text()
}

async function press(row: Row, value: string): Promise<void> {
  await row.get(`[data-testid="segment-${value}"]`).trigger('click')
}

function isDisabled(row: Row): boolean {
  return row.findAll('button, select').every((control) => control.attributes('disabled') !== undefined)
}

function voiceSelect(pane: VueWrapper) {
  return pane.get<HTMLSelectElement>('#project-speaker-voice')
}

enableAutoUnmount(afterEach)

describe('the Talk and dictation settings of a project', () => {
  beforeEach(() => {
    installStorage()
    setActivePinia(createPinia())
    installVoice()
    installSpeech(VOICES)
  })

  afterEach(() => {
    delete window.rekallDesktop
  })

  it('reads every setting from the application until one is set here', async () => {
    saveAutoSend(true)

    const pane = await openPane()

    expect(pressedIn(rowOf(pane, 'language'))).toBe('Default · English')
    expect(pressedIn(rowOf(pane, 'auto-send'))).toBe('Default · On')
    expect(pressedIn(rowOf(pane, 'pause'))).toBe('Default · 2 s')
    expect(pressedIn(rowOf(pane, 'read-aloud'))).toBe('Default · Off')
    expect(pressedIn(rowOf(pane, 'speed'))).toBe('Default · 1×')
    expect(voiceSelect(pane).element.selectedOptions[0]?.text).toBe('Default · Ava')
    expect(pane.find('[data-testid="form-row-tag"]').exists()).toBe(false)
  })

  it('offers the default first and then the choices of the setting', async () => {
    const pane = await openPane()

    expect(keysOf(rowOf(pane, 'language'))).toEqual(['Default · English', 'Italiano', 'English'])
    expect(keysOf(rowOf(pane, 'speed'))).toEqual(['Default · 1×', '0.8×', '1×', '1.2×', '1.5×'])
  })

  it('keeps a choice for the project, even one equal to the application value', async () => {
    const pane = await openPane()

    await press(rowOf(pane, 'language'), 'en-US')

    expect(ownVoiceChoice('language', PROJECT)).toBe('en-US')
    expect(rowOf(pane, 'language').get('[data-testid="form-row-tag"]').text()).toBe('Set here')
  })

  it('takes the application value back, later changes included, when Default is pressed', async () => {
    const pane = await openPane()
    await press(rowOf(pane, 'language'), 'it-IT')

    await press(rowOf(pane, 'language'), 'default')
    saveVoiceLanguage('it-IT')
    await flushPromises()

    expect(ownVoiceChoice('language', PROJECT)).toBeUndefined()
    expect(pressedIn(rowOf(pane, 'language'))).toBe('Default · Italiano')
    expect(rowOf(pane, 'language').find('[data-testid="form-row-tag"]').exists()).toBe(false)
  })

  it('disables the pause while sending is off, and the voice and speed while reading is off', async () => {
    saveAutoSend(true)
    saveReadAloud(true)
    const pane = await openPane()
    expect(isDisabled(rowOf(pane, 'pause'))).toBe(false)

    await press(rowOf(pane, 'auto-send'), 'off')
    await press(rowOf(pane, 'read-aloud'), 'off')

    expect(isDisabled(rowOf(pane, 'pause'))).toBe(true)
    expect(isDisabled(rowOf(pane, 'speaker'))).toBe(true)
    expect(isDisabled(rowOf(pane, 'speed'))).toBe(true)
  })

  it('lists the voices of the language the project speaks, named in the hint', async () => {
    saveReadAloud(true)
    const pane = await openPane()

    await press(rowOf(pane, 'language'), 'it-IT')
    await flushPromises()

    expect(rowOf(pane, 'speaker').text()).toContain('Italian voices of this Mac.')
    expect(voiceSelect(pane).findAll('option').map((option) => option.text())).toEqual(['Default · Alice', 'Alice'])
  })

  it('keeps a voice for the project and gives it up again for the default', async () => {
    saveReadAloud(true)
    saveSpeakerId('en-US', 'ava')
    const pane = await openPane()

    await voiceSelect(pane).setValue('evan')
    expect(ownVoiceChoice('speaker.en-US', PROJECT)).toBe('evan')
    expect(rowOf(pane, 'speaker').find('[data-testid="form-row-tag"]').exists()).toBe(true)

    await voiceSelect(pane).setValue('default')
    expect(ownVoiceChoice('speaker.en-US', PROJECT)).toBeUndefined()
    expect(voiceSelect(pane).element.value).toBe('default')
  })

  it('shows the default while the voice of the project is not on this Mac', async () => {
    saveSpeakerId('en-US', 'nathan', PROJECT)

    const pane = await openPane()

    expect(voiceSelect(pane).element.value).toBe('default')
  })

  it('holds the language while dictation is on', async () => {
    const pane = await openPane()

    await useDictationStore().start()
    await flushPromises()

    expect(isDisabled(rowOf(pane, 'language'))).toBe(true)
  })
})
