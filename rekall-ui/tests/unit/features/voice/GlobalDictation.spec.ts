import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount, RouterLinkStub, type VueWrapper } from '@vue/test-utils'
import { installStorage } from '../../support/memoryStorage'
import { useModalGate } from '@/composables/useModalGate'
import GlobalDictation from '@/features/voice/components/GlobalDictation.vue'
import { saveVoiceSelection } from '@/features/voice/lib/voice-storage'
import type { VoiceRecorderCallbacks } from '@/features/voice/lib/voice-recorder'

const startVoiceSessionMock = vi.fn()
const transcribeVoiceChunkMock = vi.fn()
const cancelVoiceSessionMock = vi.fn()
const startRecorderMock = vi.fn()
const recorder = { tail: null as ArrayBuffer | null, callbacks: null as VoiceRecorderCallbacks | null }

vi.mock('@/features/voice/api/voice.api', () => ({
  startVoiceSession: (...args: unknown[]) => startVoiceSessionMock(...args),
  transcribeVoiceChunk: (...args: unknown[]) => transcribeVoiceChunkMock(...args),
  cancelVoiceSession: (...args: unknown[]) => cancelVoiceSessionMock(...args)
}))

vi.mock('@/features/voice/lib/voice-recorder', () => ({
  isVoiceCaptureSupported: () => true,
  createBrowserVoiceRecorder: (callbacks: VoiceRecorderCallbacks) => {
    recorder.callbacks = callbacks
    return { start: () => startRecorderMock(), stop: () => recorder.tail, abort: vi.fn() }
  }
}))

const CHUNK = new ArrayBuffer(44 + 32_000)

function heard(text: string): void {
  transcribeVoiceChunkMock.mockResolvedValueOnce({ text, detectedLanguage: 'it', sequence: 1 })
}

function field(label: string): HTMLInputElement {
  const input = document.createElement('input')
  input.setAttribute('aria-label', label)
  document.body.append(input)
  return input
}

describe('GlobalDictation', () => {
  let wrapper: VueWrapper

  beforeEach(() => {
    installStorage()
    setActivePinia(createPinia())
    saveVoiceSelection({ provider: 'CODEX', model: 'gpt', effort: 'low', language: 'auto' })
    startVoiceSessionMock.mockReset().mockResolvedValue({ sessionId: 'sess-1' })
    transcribeVoiceChunkMock.mockReset()
    cancelVoiceSessionMock.mockReset().mockResolvedValue(undefined)
    startRecorderMock.mockReset().mockResolvedValue(undefined)
    recorder.tail = null
    wrapper = mount(GlobalDictation, { attachTo: document.body, global: { stubs: { RouterLink: RouterLinkStub } } })
  })

  afterEach(() => {
    wrapper.unmount()
    document.body.innerHTML = ''
    vi.useRealTimers()
  })

  async function turnOn(): Promise<void> {
    await wrapper.get('[data-testid="dictation-start"]').trigger('click')
    await flushPromises()
  }

  async function say(text: string): Promise<void> {
    heard(text)
    recorder.callbacks!.onChunk(CHUNK)
    await flushPromises()
  }

  it('writes into whichever field has focus and names it, staying on between fields', async () => {
    const title = field('Title')
    const notes = field('Notes')
    await turnOn()

    title.focus()
    await say('primo')
    await say('secondo')
    notes.focus()
    await flushPromises()
    await say('terzo')

    expect(title.value).toBe('primo secondo')
    expect(notes.value).toBe('terzo')
    expect(wrapper.get('[data-testid="dictation-target"]').text()).toBe('into Notes')
  })

  it('writes nothing while no field has focus', async () => {
    const title = field('Title')
    await turnOn()

    await say('perso')

    expect(title.value).toBe('')
    expect(wrapper.get('[data-testid="dictation-target"]').text()).toBe('Click a text field')
  })

  it('counts the elapsed time past the old one minute limit', async () => {
    vi.useFakeTimers()
    await turnOn()

    await vi.advanceTimersByTimeAsync(75_000)

    expect(wrapper.get('[data-testid="dictation-timer"]').text()).toBe('1:15')
  })

  it('stops at once, still writes the words already spoken and runs nothing else', async () => {
    const title = field('Title')
    await turnOn()
    title.focus()
    recorder.tail = CHUNK
    heard('coda senza rifinitura')

    await wrapper.get('[data-testid="dictation-stop"]').trigger('click')
    expect(wrapper.find('[data-testid="dictation-bar"]').exists()).toBe(false)
    await flushPromises()

    expect(title.value).toBe('coda senza rifinitura')
    expect(cancelVoiceSessionMock).toHaveBeenCalledWith('sess-1')
    expect(wrapper.find('[data-testid="dictation-problem"]').exists()).toBe(false)
  })

  it('points to the voice settings when no provider is chosen', async () => {
    saveVoiceSelection({ provider: null, model: null, effort: null, language: 'auto' })

    await turnOn()

    expect(startVoiceSessionMock).not.toHaveBeenCalled()
    expect(wrapper.getComponent(RouterLinkStub).props('to')).toBe('/settings/voice')
  })

  it('explains a refused microphone', async () => {
    startRecorderMock.mockRejectedValue(new DOMException('no', 'NotAllowedError'))

    await turnOn()

    expect(wrapper.get('[data-testid="dictation-problem"]').text()).toContain('Microphone access is off')
    expect(wrapper.find('[data-testid="dictation-start"]').exists()).toBe(true)
  })

  it('moves above an open dialog so it stays usable', async () => {
    const gate = useModalGate()
    gate.open()
    await flushPromises()

    const control = document.querySelector('[data-testid="global-dictation"]')!
    expect(control.parentElement).toBe(document.body)
    gate.close()
  })
})
