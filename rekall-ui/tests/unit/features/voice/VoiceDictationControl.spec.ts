import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { installStorage } from '../../support/memoryStorage'
import VoiceDictationControl from '@/features/voice/components/VoiceDictationControl.vue'
import { saveVoiceSelection } from '@/features/voice/lib/voice-storage'
import { createBrowserVoiceRecorder, type VoiceRecorderCallbacks } from '@/features/voice/lib/voice-recorder'
import { encodeWav16kMono } from '@/features/voice/lib/wav-encoder'

const startVoiceSessionMock = vi.fn()
const transcribeVoiceChunkMock = vi.fn()
const finishVoiceSessionMock = vi.fn()
const cancelVoiceSessionMock = vi.fn()

vi.mock('@/features/voice/api/voice.api', () => ({
  startVoiceSession: (...args: unknown[]) => startVoiceSessionMock(...args),
  transcribeVoiceChunk: (...args: unknown[]) => transcribeVoiceChunkMock(...args),
  finishVoiceSession: (...args: unknown[]) => finishVoiceSessionMock(...args),
  cancelVoiceSession: (...args: unknown[]) => cancelVoiceSessionMock(...args)
}))

interface FakeRecorderHandle {
  callbacks: VoiceRecorderCallbacks
  stop: ReturnType<typeof vi.fn>
  abort: ReturnType<typeof vi.fn>
  start: ReturnType<typeof vi.fn>
}

function makeRecorderFactory(options: {
  startImpl?: () => Promise<void>
  finalWav?: ArrayBuffer | null
} = {}) {
  let latest: FakeRecorderHandle | null = null
  const factory = (callbacks: VoiceRecorderCallbacks) => {
    const handle: FakeRecorderHandle = {
      callbacks,
      start: vi.fn(options.startImpl ?? (async () => undefined)),
      stop: vi.fn(() => options.finalWav ?? null),
      abort: vi.fn()
    }
    latest = handle
    return handle
  }
  return { factory, getLatest: () => latest! }
}

const SAMPLE_WAV = encodeWav16kMono(new Int16Array(1600))

describe('VoiceDictationControl', () => {
  beforeEach(() => {
    installStorage()
    setActivePinia(createPinia())
    startVoiceSessionMock.mockReset()
    transcribeVoiceChunkMock.mockReset()
    finishVoiceSessionMock.mockReset()
    cancelVoiceSessionMock.mockReset().mockResolvedValue(undefined)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('shows a link to Settings → Voice when no provider is configured', async () => {
    const wrapper = mount(VoiceDictationControl, {
      props: { modelValue: '' }
    })

    await wrapper.get('[data-testid="voice-mic-button"]').trigger('click')
    await flushPromises()

    expect(startVoiceSessionMock).not.toHaveBeenCalled()
    expect(wrapper.get('[data-testid="voice-dictation-strip"]').attributes('data-phase')).toBe('unconfigured')
    expect(wrapper.get('[data-testid="voice-settings-link"]').attributes('href')).toBe('/settings/voice')
  })

  it('streams chunks live into the field, locks language badge, and replaces in-place on Stop', async () => {
    saveVoiceSelection({
      provider: 'ANTIGRAVITY',
      model: 'gemini-3-flash',
      effort: 'low',
      language: 'auto'
    })
    startVoiceSessionMock.mockResolvedValue({
      sessionId: 'sess-1',
      provider: 'ANTIGRAVITY',
      mode: 'direct_audio',
      language: 'auto'
    })
    transcribeVoiceChunkMock
      .mockResolvedValueOnce({ text: 'verificare il limite', detectedLanguage: 'it', sequence: 1 })
      .mockResolvedValueOnce({ text: 'nel frontend', detectedLanguage: 'it', sequence: 2 })
    finishVoiceSessionMock.mockResolvedValue({
      text: 'Verificare il limite nel frontend.',
      detectedLanguage: 'it',
      formattingApplied: true
    })

    const { factory, getLatest } = makeRecorderFactory({ finalWav: SAMPLE_WAV })
    const wrapper = mount(VoiceDictationControl, {
      props: {
        modelValue: 'API upload:',
        joinMode: 'space',
        createRecorder: factory,
        isSupported: () => true
      }
    })

    await wrapper.get('[data-testid="voice-mic-button"]').trigger('click')
    await flushPromises()

    expect(startVoiceSessionMock).toHaveBeenCalledWith(
      { provider: 'ANTIGRAVITY', model: 'gemini-3-flash', effort: 'low', language: 'auto' },
      expect.any(AbortSignal)
    )
    expect(wrapper.get('[data-testid="voice-dictation-strip"]').attributes('data-phase')).toBe('listening')

    // Emit two chunks while speaking
    getLatest().callbacks.onChunk(SAMPLE_WAV)
    getLatest().callbacks.onChunk(SAMPLE_WAV)
    await flushPromises()

    expect(wrapper.get('[data-testid="voice-language-badge"]').text()).toBe('IT · Auto')
    expect(wrapper.emitted('update:modelValue')).toEqual([
      ['API upload: verificare il limite'],
      ['API upload: verificare il limite nel frontend']
    ])

    // Click Stop -> releases microphone and replaces dictated span in-place
    await wrapper.get('[data-testid="voice-stop"]').trigger('click')
    await flushPromises()

    expect(getLatest().stop).toHaveBeenCalledTimes(1)
    expect(finishVoiceSessionMock).toHaveBeenCalledWith('sess-1', SAMPLE_WAV, expect.any(AbortSignal))
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['API upload: Verificare il limite nel frontend.'])
    expect(wrapper.find('[data-testid="voice-dictation-strip"]').exists()).toBe(false)
  })

  it('keeps the original transcript and shows a non-blocking notice when formattingApplied is false', async () => {
    saveVoiceSelection({
      provider: 'CODEX',
      model: 'gpt-5.3-codex',
      effort: 'low',
      language: 'it'
    })
    startVoiceSessionMock.mockResolvedValue({
      sessionId: 'sess-2',
      provider: 'CODEX',
      mode: 'local_asr_with_refinement',
      language: 'it'
    })
    transcribeVoiceChunkMock.mockResolvedValueOnce({
      text: 'testo originale esatto',
      detectedLanguage: 'it',
      sequence: 1
    })
    finishVoiceSessionMock.mockResolvedValue({
      text: 'testo alterato',
      detectedLanguage: 'it',
      formattingApplied: false
    })

    const { factory, getLatest } = makeRecorderFactory()
    const wrapper = mount(VoiceDictationControl, {
      props: {
        modelValue: 'Prefisso:',
        joinMode: 'space',
        createRecorder: factory,
        isSupported: () => true
      }
    })

    await wrapper.get('[data-testid="voice-mic-button"]').trigger('click')
    await flushPromises()
    getLatest().callbacks.onChunk(SAMPLE_WAV)
    await flushPromises()

    await wrapper.get('[data-testid="voice-stop"]').trigger('click')
    await flushPromises()

    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['Prefisso: testo originale esatto'])
    expect(wrapper.get('[data-testid="voice-dictation-strip"]').attributes('data-phase')).toBe('notice')
    expect(wrapper.get('[data-testid="voice-notice-message"]').text()).toContain('Refinement skipped')
  })

  it('aborts microphone, restores preexisting text, and cancels session on Cancel', async () => {
    saveVoiceSelection({
      provider: 'CLAUDE',
      model: 'claude-sonnet-4-5',
      effort: 'low',
      language: 'it'
    })
    startVoiceSessionMock.mockResolvedValue({
      sessionId: 'sess-3',
      provider: 'CLAUDE',
      mode: 'local_asr_with_refinement',
      language: 'it'
    })
    transcribeVoiceChunkMock.mockResolvedValueOnce({
      text: 'bozza da annullare',
      detectedLanguage: 'it',
      sequence: 1
    })

    const { factory, getLatest } = makeRecorderFactory()
    const wrapper = mount(VoiceDictationControl, {
      props: {
        modelValue: 'Esistente',
        joinMode: 'space',
        createRecorder: factory,
        isSupported: () => true
      }
    })

    await wrapper.get('[data-testid="voice-mic-button"]').trigger('click')
    await flushPromises()
    getLatest().callbacks.onChunk(SAMPLE_WAV)
    await flushPromises()

    await wrapper.get('[data-testid="voice-cancel"]').trigger('click')
    await flushPromises()

    expect(getLatest().abort).toHaveBeenCalledTimes(1)
    expect(cancelVoiceSessionMock).toHaveBeenCalledWith('sess-3')
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['Esistente'])
    expect(wrapper.find('[data-testid="voice-dictation-strip"]').exists()).toBe(false)
  })

  it('discards late chunk responses when contextKey changes (e.g. switching tasks)', async () => {
    saveVoiceSelection({
      provider: 'ANTIGRAVITY',
      model: 'gemini-3-flash',
      effort: 'low',
      language: 'auto'
    })
    startVoiceSessionMock.mockResolvedValue({
      sessionId: 'sess-4',
      provider: 'ANTIGRAVITY',
      mode: 'direct_audio',
      language: 'auto'
    })

    let resolveChunk!: (value: { text: string; detectedLanguage: 'it'; sequence: number }) => void
    transcribeVoiceChunkMock.mockReturnValue(
      new Promise((resolve) => {
        resolveChunk = resolve
      })
    )

    const { factory, getLatest } = makeRecorderFactory()
    const wrapper = mount(VoiceDictationControl, {
      props: {
        modelValue: 'Task A',
        contextKey: 'task-a',
        joinMode: 'space',
        createRecorder: factory,
        isSupported: () => true
      }
    })

    await wrapper.get('[data-testid="voice-mic-button"]').trigger('click')
    await flushPromises()
    getLatest().callbacks.onChunk(SAMPLE_WAV)

    // Switch to another task while chunk is still in flight
    await wrapper.setProps({ contextKey: 'task-b', modelValue: 'Task B' })
    await flushPromises()

    expect(cancelVoiceSessionMock).toHaveBeenCalledWith('sess-4')
    expect(getLatest().abort).toHaveBeenCalledTimes(1)

    // Late response arrives after task switch -> must not emit update
    resolveChunk({ text: 'testo tardivo', detectedLanguage: 'it', sequence: 1 })
    await flushPromises()

    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  })

  it('stops microphone tracks immediately if permission resolves after Cancel', async () => {
    const stopTrack = vi.fn()
    let resolveMedia!: (stream: MediaStream) => void
    const mediaPromise = new Promise<MediaStream>((resolve) => {
      resolveMedia = resolve
    })

    const originalMediaDevices = navigator.mediaDevices
    const originalAudioContext = window.AudioContext
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: vi.fn(() => mediaPromise) }
    })
    Object.defineProperty(window, 'AudioContext', {
      configurable: true,
      value: vi.fn()
    })

    try {
      const recorder = createBrowserVoiceRecorder({
        onChunk: vi.fn(),
        onLevel: vi.fn(),
        onMaxDuration: vi.fn()
      })
      const startPromise = recorder.start()
      recorder.abort()
      resolveMedia({ getTracks: () => [{ stop: stopTrack }] } as unknown as MediaStream)
      await startPromise

      expect(stopTrack).toHaveBeenCalledTimes(1)
    } finally {
      Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: originalMediaDevices })
      Object.defineProperty(window, 'AudioContext', { configurable: true, value: originalAudioContext })
    }
  })
})
