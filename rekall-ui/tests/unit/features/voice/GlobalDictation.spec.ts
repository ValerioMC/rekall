import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { installStorage } from '../../support/memoryStorage'
import { installVoice } from './support'
import { useModalGate } from '@/composables/useModalGate'
import GlobalDictation from '@/features/voice/components/GlobalDictation.vue'
import { saveVoiceLanguage } from '@/features/voice/lib/voice-storage'
import { useDictationStore } from '@/features/voice/store/dictation.store'
import type { VoiceEvent } from '@/features/voice/model/voice'
import type { ProjectId } from '@/model/branded'

function field(label: string): HTMLInputElement {
  const input = document.createElement('input')
  input.setAttribute('aria-label', label)
  document.body.append(input)
  return input
}

describe('GlobalDictation', () => {
  let wrapper: VueWrapper
  let voice: ReturnType<typeof installVoice>

  beforeEach(() => {
    installStorage()
    setActivePinia(createPinia())
    saveVoiceLanguage('it-IT')
    voice = installVoice()
    wrapper = mount(GlobalDictation, { attachTo: document.body, props: { projectId: null, projectName: null } })
  })

  afterEach(async () => {
    await emit({ kind: 'finished' })
    wrapper.unmount()
    document.body.innerHTML = ''
    delete window.rekallDesktop
    vi.useRealTimers()
  })

  async function emit(event: VoiceEvent): Promise<void> {
    voice.emit(event)
    await flushPromises()
  }

  async function turnOn(): Promise<void> {
    await wrapper.get('[data-testid="dictation-start"]').trigger('click')
    await emit({ kind: 'listening' })
  }

  describe('the language of the project on screen', () => {
    const PROJECT = 'p-1' as ProjectId

    async function showProject(): Promise<void> {
      await wrapper.setProps({ projectId: PROJECT, projectName: 'CFA Pure' })
    }

    function key() {
      return wrapper.get('[data-testid="dictation-start"]')
    }

    beforeEach(() => void saveVoiceLanguage('en-US'))

    it('names the application value on a screen of no project', () => {
      expect(key().text()).toBe('EN')
      expect(key().attributes('title')).toBe('Start dictation · English, the default')
    })

    it('names it too on a project that sets none', async () => {
      await showProject()

      expect(key().attributes('title')).toBe('Start dictation · English, the default')
    })

    it('starts in the language the project sets, and says where it comes from', async () => {
      saveVoiceLanguage('it-IT', PROJECT)
      await showProject()
      expect(key().text()).toBe('IT')
      expect(key().attributes('title')).toBe('Start dictation · Italiano, set in CFA Pure')

      await turnOn()

      expect(voice.startVoice).toHaveBeenCalledWith('it-IT', expect.any(Function))
    })

    it('keeps the language of the run until Stop, then names the one on screen', async () => {
      saveVoiceLanguage('it-IT', PROJECT)
      await showProject()
      await turnOn()

      await wrapper.setProps({ projectId: null, projectName: null })
      expect(wrapper.get('[data-testid="dictation-bar"] [data-testid="dictation-language"]').text()).toBe('IT')
      await emit({ kind: 'finished' })

      expect(key().text()).toBe('EN')
    })
  })

  it('replaces its provisional preview and inserts the final text only once', async () => {
    const title = field('Title')
    title.focus()
    await turnOn()
    await emit({ kind: 'provisional', text: 'pr' })
    expect(wrapper.get('[data-testid="dictation-provisional"]').text()).toBe('pr')
    await emit({ kind: 'provisional', text: 'primo' })
    expect(wrapper.get('[data-testid="dictation-provisional"]').text()).toBe('primo')
    expect(title.value).toBe('')
    await emit({ kind: 'final', text: 'Primo.' })
    expect(title.value).toBe('Primo.')
    expect(wrapper.find('[data-testid="dictation-provisional"]').exists()).toBe(false)
    expect(voice.startVoice).toHaveBeenCalledWith('it-IT', expect.any(Function))
  })

  it('moves to the focused field for subsequent final text', async () => {
    const title = field('Title')
    const notes = field('Notes')
    await turnOn()
    title.focus()
    await emit({ kind: 'final', text: 'Primo' })
    await emit({ kind: 'final', text: 'secondo' })
    notes.focus()
    await emit({ kind: 'final', text: 'terzo' })
    expect(title.value).toBe('Primo secondo')
    expect(notes.value).toBe('terzo')
    expect(wrapper.get('[data-testid="dictation-target"]').text()).toBe('into Notes')
  })

  it('keeps the field selected at stop until the final results arrive', async () => {
    const title = field('Title')
    const notes = field('Notes')
    title.focus()
    await turnOn()
    await wrapper.get('[data-testid="dictation-stop"]').trigger('click')
    expect(voice.stopVoice).toHaveBeenCalledOnce()
    expect(wrapper.get('[data-testid="dictation-bar"]').text()).toContain('Finishing…')
    notes.focus()
    await emit({ kind: 'final', text: 'Ultime parole.' })
    await emit({ kind: 'finished' })
    expect(title.value).toBe('Ultime parole.')
    expect(notes.value).toBe('')
    expect(wrapper.find('[data-testid="dictation-bar"]').exists()).toBe(false)
  })

  describe('with a destination', () => {
    const write = vi.fn<(text: string) => void>()

    beforeEach(async () => {
      write.mockClear()
      await useDictationStore().start(null, { name: 'Talk', write })
      await emit({ kind: 'listening' })
    })

    it('writes final text there and not into the focused field', async () => {
      const title = field('Title')
      title.focus()
      await emit({ kind: 'final', text: 'Primo.' })
      expect(write.mock.calls).toEqual([['Primo.']])
      expect(title.value).toBe('')
    })

    it('still writes there what arrives after Stop', async () => {
      const title = field('Title')
      title.focus()
      await wrapper.get('[data-testid="dictation-stop"]').trigger('click')
      await emit({ kind: 'final', text: 'Ultime parole.' })
      expect(write.mock.calls).toEqual([['Ultime parole.']])
      expect(title.value).toBe('')
    })

    it('names it in the header with no warning and leaves the provisional words to it', async () => {
      await emit({ kind: 'provisional', text: 'pr' })
      expect(wrapper.get('[data-testid="dictation-target"]').text()).toBe('into Talk')
      expect(wrapper.get('[data-testid="dictation-bar"]').classes()).not.toContain('is-warn')
      expect(wrapper.find('[data-testid="dictation-provisional"]').exists()).toBe(false)
    })
  })

  it('stills and dims the bars while the microphone rests, and the clock goes on', async () => {
    vi.useFakeTimers()
    const bars = () => wrapper.get('.dictation-eq').classes()
    field('Title').focus()
    await turnOn()
    expect(bars()).toContain('dictation-eq--live')

    await useDictationStore().rest(true)
    await vi.advanceTimersByTimeAsync(2_000)
    expect(bars()).toEqual(['dictation-eq', 'dictation-eq--resting'])
    expect(wrapper.get('[data-testid="dictation-timer"]').text()).toBe('0:02')

    await useDictationStore().rest(false)
    await flushPromises()
    expect(bars()).toContain('dictation-eq--live')
  })

  it('shows model download and reports a native failure', async () => {
    await wrapper.get('[data-testid="dictation-start"]').trigger('click')
    await emit({ kind: 'downloading' })
    expect(wrapper.get('[data-testid="dictation-bar"]').text()).toContain('Downloading Apple speech model')
    await emit({ kind: 'failed', text: 'Allow Rekall to use the microphone in System Settings.' })
    expect(wrapper.get('[data-testid="dictation-problem"]').text()).toContain('System Settings')
  })

  it('keeps the dictation control above a dialog', async () => {
    const gate = useModalGate()
    gate.open()
    try {
      await flushPromises()
      expect(document.querySelector('[data-testid="global-dictation"]')?.parentElement).toBe(document.body)
    } finally {
      gate.close()
    }
  })
})
