import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import VoiceSection from '@/features/voice/components/VoiceSection.vue'
import {
  readSpeakerId,
  saveReadAloud,
  saveSpeakerId,
  saveSpeechSpeed,
  saveVoiceLanguage
} from '@/features/voice/lib/voice-storage'
import type { SpeakerVoice } from '@/features/voice/model/speech'
import { useDictationStore } from '@/features/voice/store/dictation.store'
import { installStorage } from '../../support/memoryStorage'
import { installSpeech, installVoice } from './support'

const AVA: SpeakerVoice = { id: 'ava', name: 'Ava', quality: 'premium' }
const ZOE: SpeakerVoice = { id: 'zoe', name: 'Zoe', quality: 'premium' }
const EVAN: SpeakerVoice = { id: 'evan', name: 'Evan', quality: 'enhanced' }
const SAMANTHA: SpeakerVoice = { id: 'samantha', name: 'Samantha', quality: 'basic' }
const ALICE: SpeakerVoice = { id: 'alice', name: 'Alice', quality: 'basic' }
const FEDERICA: SpeakerVoice = { id: 'federica', name: 'Federica', quality: 'basic' }
const DOWNLOADED = { 'en-US': [AVA, ZOE, EVAN, SAMANTHA], 'it-IT': [ALICE] }
const BASIC = { 'en-US': [SAMANTHA], 'it-IT': [ALICE, FEDERICA] }

async function openSection(): Promise<VueWrapper> {
  const section = mount(VoiceSection)
  await flushPromises()
  return section
}

async function openReadingAloud(): Promise<VueWrapper> {
  saveReadAloud(true)
  return openSection()
}

function panelsOf(section: VueWrapper): string[] {
  return section.findAll('section').map((panel) => panel.attributes('aria-label') ?? '')
}

function switchNamed(section: VueWrapper, name: string) {
  return section.get(`[role="switch"][aria-label="${name}"]`)
}

function voiceShown(section: VueWrapper): string {
  return section.get<HTMLSelectElement>('#speaker-voice').element.value
}

function sampleKey(section: VueWrapper) {
  return section.get('[data-testid="voice-sample"]')
}

function sampleSays(section: VueWrapper): string {
  return sampleKey(section).findAll('.inline-flex:not(.invisible)').map((face) => face.text()).join()
}

async function chooseLanguage(section: VueWrapper, language: string): Promise<void> {
  await section.get('#dictation-language').setValue(language)
  await flushPromises()
}

afterEach(() => vi.useRealTimers())
enableAutoUnmount(afterEach)

describe('the choices of Talk and dictation', () => {
  beforeEach(() => {
    installStorage()
    setActivePinia(createPinia())
  })

  afterEach(() => {
    delete window.rekallDesktop
  })

  describe('what each Mac shows', () => {
    it('shows all three panels where the Mac dictates and speaks', async () => {
      installVoice()
      installSpeech(DOWNLOADED)

      expect(panelsOf(await openSection())).toEqual(['Language', 'When you stop speaking', 'When the answer arrives'])
    })

    it('leaves the answer out where the Mac only dictates', async () => {
      installVoice()

      expect(panelsOf(await openSection())).toEqual(['Language', 'When you stop speaking'])
    })

    it('leaves the pause out where the Mac only speaks, and says what the language is for', async () => {
      installSpeech(DOWNLOADED)
      const section = await openSection()

      expect(panelsOf(section)).toEqual(['Language', 'When the answer arrives'])
      expect(section.get('section[aria-label="Language"]').text()).toContain('The language the answers are read in.')
    })
  })

  describe('rows under a switch', () => {
    it('are disabled, not hidden, while both options are off', async () => {
      installVoice()
      installSpeech(DOWNLOADED)
      const section = await openSection()

      expect(section.get('[data-testid="pause-ruler"]').attributes('disabled')).toBeDefined()
      expect(section.get('#speaker-voice').attributes('disabled')).toBeDefined()
      expect(sampleKey(section).attributes('disabled')).toBeDefined()
      expect(section.get('[data-testid="segment-1.2"]').attributes('disabled')).toBeDefined()
    })

    it('follow their own switch and no other', async () => {
      installVoice()
      installSpeech(DOWNLOADED)
      const section = await openSection()

      await switchNamed(section, 'Send by itself after a pause').trigger('click')
      expect(section.get('[data-testid="pause-ruler"]').attributes('disabled')).toBeUndefined()
      expect(section.get('#speaker-voice').attributes('disabled')).toBeDefined()

      await switchNamed(section, 'Read the answer aloud').trigger('click')
      expect(section.get('#speaker-voice').attributes('disabled')).toBeUndefined()
      expect(sampleKey(section).attributes('disabled')).toBeUndefined()
      expect(section.get('[data-testid="segment-1.2"]').attributes('disabled')).toBeUndefined()
    })

    it('leave the language alone, which only waits for dictation to stop', async () => {
      installVoice()
      const section = await openSection()
      expect(section.get('#dictation-language').attributes('disabled')).toBeUndefined()

      await useDictationStore().start()

      expect(section.get('#dictation-language').attributes('disabled')).toBeDefined()
    })
  })

  describe('the voice', () => {
    it('is picked from groups by quality, in the order of the Mac', async () => {
      installSpeech(DOWNLOADED)
      const section = await openReadingAloud()

      const groups = section.findAll('#speaker-voice optgroup').map((group) => [
        group.attributes('label'),
        group.findAll('option').map((voice) => voice.text())
      ])
      expect(groups).toEqual([
        ['Premium', ['Ava', 'Zoe']],
        ['Enhanced', ['Evan']],
        ['Basic', ['Samantha']]
      ])
    })

    it('is the first one listed until another is chosen, with its quality beside it', async () => {
      installSpeech(DOWNLOADED)
      const section = await openReadingAloud()
      expect(voiceShown(section)).toBe('ava')
      expect(readSpeakerId('en-US')).toBeNull()

      await section.get('#speaker-voice').setValue('evan')

      expect(readSpeakerId('en-US')).toBe('evan')
      expect(voiceShown(section)).toBe('evan')
      expect(section.get('[data-testid="voice-quality"]').text()).toBe('Enhanced')
    })

    it('goes back to the first one when the chosen one is gone, and the choice stays saved', async () => {
      saveSpeakerId('en-US', 'nathan')
      installSpeech(DOWNLOADED)
      const section = await openReadingAloud()

      expect(voiceShown(section)).toBe('ava')
      expect(readSpeakerId('en-US')).toBe('nathan')
    })

    it('is remembered for each language', async () => {
      saveSpeakerId('en-US', 'zoe')
      installVoice()
      const { speechVoices } = installSpeech(DOWNLOADED)
      const section = await openReadingAloud()

      await chooseLanguage(section, 'it-IT')
      expect(voiceShown(section)).toBe('alice')

      await chooseLanguage(section, 'en-US')
      expect(voiceShown(section)).toBe('zoe')
      expect(speechVoices.mock.calls).toEqual([['en-US'], ['it-IT'], ['en-US']])
    })

    it('appears by itself once downloaded, when the window gets the focus back', async () => {
      const { speechVoices } = installSpeech(BASIC)
      const section = await openReadingAloud()
      expect(voiceShown(section)).toBe('samantha')

      speechVoices.mockResolvedValue([ZOE, SAMANTHA])
      window.dispatchEvent(new Event('focus'))
      await flushPromises()
      expect(voiceShown(section)).toBe('zoe')

      section.unmount()
      window.dispatchEvent(new Event('focus'))
      expect(speechVoices).toHaveBeenCalledTimes(2)
    })

    it('comes from the list of the language chosen last, however late another list arrives', async () => {
      const { speechVoices } = installSpeech(DOWNLOADED)
      let answerInEnglish: (voices: readonly SpeakerVoice[]) => void = () => undefined
      speechVoices.mockImplementationOnce(() => new Promise((resolve) => (answerInEnglish = resolve)))
      const section = await openReadingAloud()

      await chooseLanguage(section, 'it-IT')
      answerInEnglish([AVA])
      await flushPromises()

      expect(voiceShown(section)).toBe('alice')
    })

    it('says that a language has none, and offers no sample of it', async () => {
      installSpeech({ 'en-US': [] })
      const section = await openReadingAloud()

      expect(section.get('#speaker-voice').text()).toBe('No voice in this language')
      expect(section.get('#speaker-voice').attributes('disabled')).toBeDefined()
      expect(sampleKey(section).attributes('disabled')).toBeDefined()
      expect(section.find('[data-testid="better-voices"]').exists()).toBe(false)
    })

    it('says in its row when the Mac cannot list the voices', async () => {
      const { speechVoices } = installSpeech(DOWNLOADED)
      speechVoices.mockRejectedValueOnce(new Error('Could not list the voices of this Mac: busy'))
      const section = await openReadingAloud()

      expect(section.get('[data-testid="voice-failure"]').text()).toBe('Could not list the voices of this Mac: busy')
    })

    it('goes back to the saved one when the browser refuses to keep another', async () => {
      installSpeech(DOWNLOADED)
      const section = await openReadingAloud()
      installStorage({
        getItem: (key: string) => (key === 'rekall.voice.readAloud' ? 'on' : null),
        setItem: () => {
          throw new Error('full')
        }
      })

      await section.get('#speaker-voice').setValue('evan')

      expect(voiceShown(section)).toBe('ava')
    })
  })

  describe('the notice about better voices', () => {
    it('names the language whose voices are all basic, and opens the settings of macOS', async () => {
      const { openVoiceSettings } = installSpeech(BASIC)
      const section = await openSection()
      const notice = section.get('[data-testid="better-voices"]')
      expect(notice.get('strong').text()).toBe('This Mac only has its basic English voice.')

      await notice.get('button').trigger('click')
      expect(openVoiceSettings).toHaveBeenCalledOnce()

      await chooseLanguage(section, 'it-IT')
      expect(notice.get('strong').text()).toBe('This Mac only has its basic Italian voices.')
    })

    it('is not there while the language has a better voice', async () => {
      installSpeech(DOWNLOADED)

      expect((await openSection()).find('[data-testid="better-voices"]').exists()).toBe(false)
    })
  })

  describe('the sample', () => {
    beforeEach(() => void vi.useFakeTimers())

    it.each([
      ['en-US', 'ava', 'The discount comes off first, and VAT is added to what is left.'],
      ['it-IT', 'alice', "Lo sconto si toglie prima, e l'IVA si aggiunge a quello che resta."]
    ] as const)('reads a sentence in %s with the voice and the speed on the page', async (language, voiceId, text) => {
      saveVoiceLanguage(language)
      saveSpeechSpeed('1.2')
      const { speak, emit } = installSpeech(DOWNLOADED)
      const section = await openReadingAloud()

      await sampleKey(section).trigger('click')
      expect(speak.mock.lastCall?.[0]).toEqual({ text, language, voiceId, speed: '1.2' })
      expect(sampleSays(section)).toBe('Stop')

      emit({ kind: 'started' })
      await flushPromises()
      expect(sampleSays(section)).toBe('Stop')

      emit({ kind: 'finished' })
      await flushPromises()
      expect(sampleSays(section)).toBe('Play a sample')
    })

    it('stops at a second press, and what the first one still says is not heard', async () => {
      const { silence, emit } = installSpeech(DOWNLOADED)
      const section = await openReadingAloud()
      await sampleKey(section).trigger('click')

      await sampleKey(section).trigger('click')
      expect(silence).toHaveBeenCalledOnce()
      expect(sampleSays(section)).toBe('Play a sample')

      emit({ kind: 'failed', text: 'macOS stopped the voice before the sentence ended.' })
      await flushPromises()
      expect(section.find('[data-testid="voice-failure"]').exists()).toBe(false)
    })

    it.each([
      ['the voice', (section: VueWrapper) => section.get('#speaker-voice').setValue('evan')],
      ['the speed', (section: VueWrapper) => section.get('[data-testid="segment-1.5"]').trigger('click')],
      ['the language', (section: VueWrapper) => section.get('#dictation-language').setValue('it-IT')],
      ['the switch', (section: VueWrapper) => switchNamed(section, 'Read the answer aloud').trigger('click')]
    ])('stops when %s changes', async (_what, change) => {
      const { silence } = installSpeech(DOWNLOADED)
      const section = await openReadingAloud()
      await sampleKey(section).trigger('click')

      await change(section)

      expect(silence).toHaveBeenCalledOnce()
      expect(sampleSays(section)).toBe('Play a sample')
    })

    it('stops when the page closes, and leaves any other voice alone', async () => {
      const { silence } = installSpeech(DOWNLOADED)
      const quiet = await openReadingAloud()
      quiet.unmount()
      expect(silence).not.toHaveBeenCalled()

      const section = await openReadingAloud()
      await sampleKey(section).trigger('click')
      section.unmount()
      expect(silence).toHaveBeenCalledOnce()
    })

    it('says in its row why it failed, until something else is chosen', async () => {
      const { emit } = installSpeech(DOWNLOADED)
      const section = await openReadingAloud()
      await sampleKey(section).trigger('click')

      emit({ kind: 'failed', text: 'macOS stopped the voice before the sentence ended.' })
      await flushPromises()
      expect(section.get('[role="alert"]').text()).toBe('macOS stopped the voice before the sentence ended.')
      expect(sampleSays(section)).toBe('Play a sample')

      await section.get('#speaker-voice').setValue('evan')
      expect(section.find('[role="alert"]').exists()).toBe(false)
    })

    it('says in its row why the desktop app refused it', async () => {
      const { speak } = installSpeech(DOWNLOADED)
      speak.mockRejectedValueOnce(new Error('unknown variant `3`'))
      const section = await openReadingAloud()

      await sampleKey(section).trigger('click')
      await flushPromises()

      expect(section.get('[role="alert"]').text()).toBe('unknown variant `3`')
      expect(sampleSays(section)).toBe('Play a sample')
    })

    it('is not heard by dictation: the microphone rests until its echo has died', async () => {
      const { restVoice } = installVoice()
      const { emit } = installSpeech(DOWNLOADED)
      const section = await openReadingAloud()
      await useDictationStore().start()

      await sampleKey(section).trigger('click')
      await flushPromises()
      expect(restVoice.mock.calls).toEqual([[true]])

      emit({ kind: 'finished' })
      await vi.advanceTimersByTimeAsync(299)
      expect(restVoice.mock.calls).toEqual([[true]])
      await vi.advanceTimersByTimeAsync(1)
      expect(restVoice.mock.calls).toEqual([[true], [false]])
    })

    it('gives the microphone back when the page closes', async () => {
      const { restVoice } = installVoice()
      installSpeech(DOWNLOADED)
      const section = await openReadingAloud()
      await useDictationStore().start()
      await sampleKey(section).trigger('click')
      await flushPromises()

      section.unmount()
      await vi.advanceTimersByTimeAsync(300)

      expect(restVoice.mock.lastCall).toEqual([false])
    })
  })
})
