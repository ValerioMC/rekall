import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { installStorage } from '../../support/memoryStorage'
import { useModalGate } from '@/composables/useModalGate'
import GlobalDictation from '@/features/voice/components/GlobalDictation.vue'
import { saveVoiceLanguage } from '@/features/voice/lib/voice-storage'
import { useDictationStore } from '@/features/voice/store/dictation.store'
import type { VoiceEvent, VoiceLanguage } from '@/features/voice/model/voice'

let receive: ((event: VoiceEvent) => void) | undefined
const startVoice = vi.fn(async (_language: VoiceLanguage, onEvent: (event: VoiceEvent) => void) => {
  receive = onEvent
})
const stopVoice = vi.fn(async () => {})

function field(label: string): HTMLInputElement {
  const input = document.createElement('input')
  input.setAttribute('aria-label', label)
  document.body.append(input)
  return input
}

async function emit(event: VoiceEvent): Promise<void> {
  if (!receive) throw new Error('Dictation has no listener')
  receive(event)
  await flushPromises()
}

describe('GlobalDictation', () => {
  let wrapper: VueWrapper

  beforeEach(() => {
    installStorage()
    setActivePinia(createPinia())
    saveVoiceLanguage('it-IT')
    window.rekallDesktop = { pickFolder: async () => null, startVoice, stopVoice }
    startVoice.mockClear()
    stopVoice.mockClear()
    receive = undefined
    wrapper = mount(GlobalDictation, { attachTo: document.body })
  })

  afterEach(async () => {
    if (receive) await emit({ kind: 'finished' })
    wrapper.unmount()
    document.body.innerHTML = ''
    delete window.rekallDesktop
    vi.useRealTimers()
  })

  async function turnOn(): Promise<void> {
    await wrapper.get('[data-testid="dictation-start"]').trigger('click')
    await emit({ kind: 'listening' })
  }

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
    expect(startVoice).toHaveBeenCalledWith('it-IT', expect.any(Function))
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
    expect(stopVoice).toHaveBeenCalledOnce()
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
      await useDictationStore().start({ name: 'Talk', write })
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
