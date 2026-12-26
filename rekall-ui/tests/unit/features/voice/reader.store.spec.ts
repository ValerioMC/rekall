import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { SentenceToRead, SpeechEvent } from '@/features/voice/model/speech'
import { useDictationStore } from '@/features/voice/store/dictation.store'
import { useReaderStore } from '@/features/voice/store/reader.store'
import { installStorage } from '../../support/memoryStorage'
import { installSpeech, installVoice } from './support'

const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms)

function sentence(text: string, reader = 'talk'): SentenceToRead {
  return { reader, id: text, utterance: { text, language: 'en-US', speed: '1' } }
}

describe('the voice that reads', () => {
  let voice: ReturnType<typeof installVoice>
  let speech: ReturnType<typeof installSpeech>
  let calls: string[]

  beforeEach(async () => {
    vi.useFakeTimers()
    installStorage()
    setActivePinia(createPinia())
    voice = installVoice()
    speech = installSpeech()
    await useDictationStore().start()
    voice.emit({ kind: 'listening' })
    calls = []
    voice.restVoice.mockImplementation(async (resting) => void calls.push(resting ? 'rest' : 'listen'))
    speech.silence.mockImplementation(async () => void calls.push('silence'))
    const { speak } = speech
    const deliver = speak.getMockImplementation()!
    speak.mockImplementation(async (utterance, onEvent) => {
      calls.push(utterance.text)
      await deliver(utterance, onEvent)
    })
  })

  afterEach(() => {
    delete window.rekallDesktop
    vi.useRealTimers()
  })

  function heardBy(call: number): (event: SpeechEvent) => void {
    return speech.speak.mock.calls[call]![1]
  }

  async function ask(text: string, reader?: string): Promise<void> {
    void useReaderStore().read(sentence(text, reader))
    await wait(0)
  }

  async function readToItsEnd(text: string): Promise<void> {
    await ask(text)
    speech.emit({ kind: 'started' })
    speech.emit({ kind: 'finished' })
    await wait(0)
  }

  it('rests the microphone before the first sentence, reads in order, and listens 300 ms after the last', async () => {
    const reader = useReaderStore()

    await readToItsEnd('First.')
    await wait(500)
    await readToItsEnd('Second.')
    expect(reader.reading).toEqual({ reader: 'talk', sentenceId: 'Second.', stage: 'ended' })
    reader.finish('talk')
    expect(reader.reading).toBeNull()
    await wait(299)
    expect(calls).toEqual(['rest', 'First.', 'Second.'])
    await wait(1)

    expect(calls).toEqual(['rest', 'First.', 'Second.', 'listen'])
  })

  it('tells which sentence is heard, from the moment it starts', async () => {
    const reader = useReaderStore()

    await ask('First.')
    expect([reader.reading?.stage, reader.isSpeaking]).toEqual(['asked', true])
    speech.emit({ kind: 'started' })
    expect([reader.reading?.stage, reader.isSpeaking]).toEqual(['started', true])
    speech.emit({ kind: 'finished' })
    expect([reader.reading?.stage, reader.isSpeaking]).toEqual(['ended', false])
  })

  it('is over with its sentence when nothing follows it', async () => {
    const reader = useReaderStore()

    void reader.read(sentence('Only this.'))
    reader.finish('talk')
    await wait(0)
    expect(reader.isSpeaking).toBe(true)
    speech.emit({ kind: 'finished' })

    expect(reader.reading).toBeNull()
  })

  it('listens again when the next sentence takes more than two seconds', async () => {
    await readToItsEnd('First.')

    await wait(1_999)
    expect(calls).toEqual(['rest', 'First.'])
    expect(useReaderStore().reading).not.toBeNull()
    await wait(1)
    expect(calls).toEqual(['rest', 'First.', 'listen'])
    expect(useReaderStore().reading).toBeNull()
  })

  it.each<[string, () => Promise<unknown>, string]>([
    ['fails', async () => speech.emit({ kind: 'failed', text: 'macOS stopped the voice.' }), 'macOS stopped the voice.'],
    ['does not start within 5 seconds', () => wait(5_000), 'The voice did not start.'],
    [
      'does not end within 60 seconds',
      async () => {
        await wait(4_900)
        speech.emit({ kind: 'started' })
        await wait(59_999)
        expect(useReaderStore().failure).toBeNull()
        await wait(1)
      },
      'The voice did not finish the sentence.'
    ]
  ])('is silenced, gives the microphone back and says why when a sentence %s', async (_what, goWrong, reason) => {
    const reader = useReaderStore()
    await ask('First.')

    await goWrong()
    expect(reader.failure).toEqual({ reader: 'talk', text: reason })
    expect(reader.reading).toBeNull()
    await wait(300)

    expect(calls).toEqual(['rest', 'First.', 'silence', 'listen'])
  })

  it('says why the desktop app refused a sentence, until the next one is read', async () => {
    const reader = useReaderStore()
    speech.speak.mockRejectedValueOnce(new Error('No such command'))

    await reader.read(sentence('First.'))
    expect(reader.failure).toEqual({ reader: 'talk', text: 'No such command' })
    void reader.read(sentence('Second.'))

    expect(reader.failure).toBeNull()
  })

  it('is silenced by the one who reads, and what the sentence still says is not heard', async () => {
    const reader = useReaderStore()
    await ask('First.')
    speech.emit({ kind: 'started' })

    reader.silence('talk')
    expect(reader.reading).toBeNull()
    speech.emit({ kind: 'silenced' })
    speech.emit({ kind: 'failed', text: 'macOS stopped the voice.' })
    await wait(300)

    expect(reader.failure).toBeNull()
    expect(calls).toEqual(['rest', 'First.', 'silence', 'listen'])
  })

  it('is not silenced by anyone else', async () => {
    const reader = useReaderStore()
    await ask('First.')

    reader.silence('sample')
    reader.finish('sample')

    expect(reader.isSpeaking).toBe(true)
    expect(speech.silence).not.toHaveBeenCalled()
  })

  it('leaves one reader for another, and the microphone stays at rest', async () => {
    const reader = useReaderStore()
    await ask('An answer.')

    await ask('A sample.', 'sample')
    heardBy(0)({ kind: 'silenced' })
    await wait(1_000)

    expect(calls).toEqual(['rest', 'An answer.', 'silence', 'A sample.'])
    expect(reader.reading?.reader).toBe('sample')
  })

  it('rests a microphone turned on while it reads, once the desktop has taken the run', async () => {
    voice.emit({ kind: 'finished' })
    await ask('First.')
    expect(calls).toEqual(['First.'])
    let takeTheRun = (): void => {}
    voice.startVoice.mockImplementationOnce(() => new Promise<void>((resolve) => (takeTheRun = resolve)))

    void useDictationStore().start()
    await wait(0)
    expect([useDictationStore().isResting, calls]).toEqual([true, ['First.']])
    takeTheRun()
    await wait(0)

    expect(calls).toEqual(['First.', 'rest'])
  })

  it('waits until the microphone is at rest, but not for one that is still starting', async () => {
    let takeTheRest = (): void => {}
    voice.restVoice.mockImplementationOnce(() => new Promise<void>((resolve) => (takeTheRest = resolve)))
    await ask('First.')
    expect(calls).toEqual([])
    takeTheRest()
    await wait(0)
    expect(calls).toEqual(['First.'])

    useReaderStore().silence('talk')
    voice.emit({ kind: 'finished' })
    voice.startVoice.mockImplementationOnce(() => new Promise<void>(() => {}))
    void useDictationStore().start()
    await ask('Second.')
    expect(calls).toEqual(['First.', 'silence', 'Second.'])
  })

  it('says nothing that was silenced before the microphone was at rest', async () => {
    const reader = useReaderStore()
    void reader.read(sentence('First.'))
    reader.silence('talk')
    await wait(300)

    expect(speech.speak).not.toHaveBeenCalled()
    expect(voice.restVoice.mock.calls).toEqual([[true], [false]])
  })

  it('does nothing on a machine that cannot speak', async () => {
    delete window.rekallDesktop
    const reader = useReaderStore()

    await reader.read(sentence('First.'))

    expect(reader.reading).toBeNull()
    expect(useDictationStore().isResting).toBe(false)
  })
})
