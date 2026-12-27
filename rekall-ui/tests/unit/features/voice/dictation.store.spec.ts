import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises } from '@vue/test-utils'
import { saveVoiceLanguage } from '@/features/voice/lib/voice-storage'
import { useDictationStore } from '@/features/voice/store/dictation.store'
import type { ProjectId } from '@/model/branded'
import { installStorage } from '../../support/memoryStorage'
import { installVoice } from './support'

describe('the dictation store', () => {
  let voice: ReturnType<typeof installVoice>

  beforeEach(() => {
    vi.useFakeTimers()
    installStorage()
    setActivePinia(createPinia())
    voice = installVoice()
  })

  afterEach(() => {
    voice.emit({ kind: 'finished' })
    delete window.rekallDesktop
    vi.useRealTimers()
  })

  async function listening() {
    const dictation = useDictationStore()
    await dictation.start()
    voice.emit({ kind: 'listening' })
    return dictation
  }

  it('says who is speaking, and since when it is quiet, from the sound and not from the words', async () => {
    const dictation = await listening()
    expect([dictation.isSpeaking, dictation.quietSince]).toEqual([false, null])

    voice.emit({ kind: 'speaking' })
    expect([dictation.isSpeaking, dictation.quietSince]).toEqual([true, null])

    vi.setSystemTime(10_250)
    voice.emit({ kind: 'quiet' })
    vi.setSystemTime(11_000)
    voice.emit({ kind: 'provisional', text: 'late words' })
    expect([dictation.isSpeaking, dictation.quietSince]).toEqual([false, 10_000])

    voice.emit({ kind: 'speaking' })
    expect([dictation.isSpeaking, dictation.quietSince]).toEqual([true, null])
  })

  it('rests the microphone, and wakes it, without ending the run', async () => {
    const dictation = await listening()

    await dictation.rest(true)
    await dictation.rest(true)
    expect(voice.restVoice.mock.calls).toEqual([[true]])
    expect([dictation.isResting, dictation.phase]).toEqual([true, 'listening'])

    await dictation.rest(false)
    expect(voice.restVoice.mock.calls).toEqual([[true], [false]])
    expect([dictation.isResting, dictation.phase]).toEqual([false, 'listening'])
    expect(voice.stopVoice).not.toHaveBeenCalled()
  })

  it('starts in the language of the project it is given, and keeps it for the run', async () => {
    const project = 'p-1' as ProjectId
    saveVoiceLanguage('it-IT', project)
    const dictation = useDictationStore()

    await dictation.start(project)
    saveVoiceLanguage('en-US', project)

    expect(voice.startVoice).toHaveBeenCalledWith('it-IT', expect.any(Function))
    expect(dictation.runLanguage).toBe('it-IT')
  })

  it('rests only while a run is on', async () => {
    const dictation = useDictationStore()
    await dictation.rest(true)
    expect(dictation.isResting).toBe(false)
    expect(voice.restVoice).not.toHaveBeenCalled()
  })

  it('asks for the rest only after the desktop has taken the run', async () => {
    let takeTheRun = () => {}
    voice.startVoice.mockImplementationOnce(() => new Promise<void>((resolve) => (takeTheRun = resolve)))
    const dictation = useDictationStore()
    void dictation.start()
    void dictation.rest(true)
    await flushPromises()
    expect(dictation.isResting).toBe(true)
    expect(voice.restVoice).not.toHaveBeenCalled()

    takeTheRun()
    await flushPromises()
    expect(voice.restVoice.mock.calls).toEqual([[true]])
  })

  it.each([
    { kind: 'finished' } as const,
    { kind: 'failed', text: 'The microphone changed.' } as const
  ])('forgets the sound and the rest when a run ends with $kind', async (last) => {
    const dictation = await listening()
    voice.emit({ kind: 'speaking' })
    await dictation.rest(true)
    voice.emit(last)
    expect([dictation.isSpeaking, dictation.quietSince, dictation.isResting]).toEqual([false, null, false])

    await dictation.start()
    voice.emit({ kind: 'listening' })
    voice.emit({ kind: 'quiet' })
    voice.emit(last)
    expect(dictation.quietSince).toBeNull()
  })

  it('ends the run and says why when the microphone cannot rest', async () => {
    const dictation = await listening()
    voice.restVoice.mockRejectedValueOnce(new Error('rest_voice not allowed'))
    await dictation.rest(true)
    expect([dictation.phase, dictation.failure]).toEqual(['error', 'rest_voice not allowed'])
  })
})
