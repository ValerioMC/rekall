import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { effectScope, ref, shallowRef, type EffectScope } from 'vue'
import { useSpokenAnswers, type SpokenAnswers } from '@/features/talk/composables/useSpokenAnswers'
import type { TalkEntry } from '@/features/talk/lib/talk-entries'
import { saveReadAloud, saveSpeakerId, saveSpeechSpeed, saveVoiceLanguage } from '@/features/voice/lib/voice-storage'
import { useDictationStore } from '@/features/voice/store/dictation.store'
import { useReaderStore } from '@/features/voice/store/reader.store'
import type { TerminalId } from '@/model/branded'
import { installStorage } from '../../support/memoryStorage'
import { installSpeech, installVoice } from '../voice/support'
import type { ProjectId } from '@/model/branded'

const PROJECT = 'p-1' as ProjectId

const CHAT = 'chat-1' as TerminalId
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms)

describe('the answers read aloud', () => {
  let voice: ReturnType<typeof installVoice>
  let speech: ReturnType<typeof installSpeech>
  let scope: EffectScope
  const session = ref(CHAT)
  const isReplayed = ref(true)
  const isWorking = ref(true)
  const wasStopped = ref(false)
  const entries = shallowRef<readonly TalkEntry[]>([])
  const requestId = ref<string | null>(null)
  const mayStart = ref(true)

  beforeEach(async () => {
    vi.useFakeTimers()
    installStorage()
    setActivePinia(createPinia())
    voice = installVoice()
    speech = installSpeech()
    saveReadAloud(true)
    session.value = CHAT
    isReplayed.value = true
    isWorking.value = true
    wasStopped.value = false
    entries.value = []
    requestId.value = null
    mayStart.value = true
    scope = effectScope()
    await useDictationStore().start()
    voice.emit({ kind: 'listening' })
  })

  afterEach(() => {
    scope.stop()
    delete window.rekallDesktop
    vi.useRealTimers()
  })

  function open(): SpokenAnswers {
    return scope.run(() =>
      useSpokenAnswers({
        projectId: () => PROJECT,
        session: () => session.value,
        isReplayed: () => isReplayed.value,
        isWorking: () => isWorking.value,
        wasStopped: () => wasStopped.value,
        entries: () => entries.value,
        requestId: () => requestId.value,
        mayStart: () => mayStart.value
      })
    )!
  }

  function spokenSoFar(): string[] {
    return speech.speak.mock.calls.map(([utterance]) => utterance.text)
  }

  async function answer(key: string, text: string, complete = true): Promise<void> {
    const kept = entries.value.filter((entry) => entry.key !== key)
    entries.value = [...kept, { kind: 'answer', key, text, complete }]
    await wait(0)
  }

  async function person(key: string): Promise<void> {
    entries.value = [...entries.value, { kind: 'typed', key, text: 'Go on.' }]
    await wait(0)
  }

  async function hearOne(): Promise<void> {
    speech.emit({ kind: 'started' })
    speech.emit({ kind: 'finished' })
    await wait(0)
  }

  it('are read a sentence at a time with the language, the voice and the speed of Settings', async () => {
    saveVoiceLanguage('it-IT')
    saveSpeakerId('it-IT', 'alice')
    saveSpeechSpeed('1.2')
    const { isReading } = open()

    await answer('a', 'Fatto. Vuoi altro?')
    expect(speech.speak.mock.lastCall?.[0]).toEqual({ text: 'Fatto.', language: 'it-IT', voiceId: 'alice', speed: '1.2' })
    expect(isReading.value).toBe(true)
    await hearOne()
    expect(spokenSoFar()).toEqual(['Fatto.', 'Vuoi altro?'])
    await hearOne()

    expect(isReading.value).toBe(false)
    await wait(60_000)
    expect(spokenSoFar()).toEqual(['Fatto.', 'Vuoi altro?'])
  })

  it('are read with the language, the voice and the speed the project sets', async () => {
    saveSpeakerId('it-IT', 'alice')
    saveVoiceLanguage('it-IT', PROJECT)
    saveSpeakerId('it-IT', 'federica', PROJECT)
    saveSpeechSpeed('1.5', PROJECT)
    const { aloudIn } = open()

    await answer('a', 'Fatto.')

    expect(aloudIn.value).toBe('it-IT')
    expect(speech.speak.mock.lastCall?.[0]).toEqual({ text: 'Fatto.', language: 'it-IT', voiceId: 'federica', speed: '1.5' })
  })

  it('are not read in a project that turns reading off', async () => {
    saveReadAloud(false, PROJECT)
    const { aloudIn } = open()

    await answer('a', 'It runs.')

    expect(aloudIn.value).toBeNull()
    expect(spokenSoFar()).toEqual([])
  })

  it('begin while the answer is still arriving', async () => {
    open()

    await answer('a', 'It runs. It is do', false)
    expect(spokenSoFar()).toEqual(['It runs.'])
    await hearOne()
    expect(spokenSoFar()).toEqual(['It runs.'])
    await answer('a', 'It runs. It is done.')

    expect(spokenSoFar()).toEqual(['It runs.', 'It is done.'])
  })

  it('leave out those that were there before the panel opened, also when they are replayed after it', async () => {
    isReplayed.value = false
    await answer('a', 'An old answer.')
    open()
    await answer('b', 'Another old one, still replayed.')
    expect(spokenSoFar()).toEqual([])

    isReplayed.value = true
    await wait(60_000)
    expect(spokenSoFar()).toEqual([])
    await answer('c', 'A new one.')

    expect(spokenSoFar()).toEqual(['A new one.'])
  })

  it('go on when the console opens the stream again', async () => {
    open()
    await answer('a', 'It runs. It is do', false)

    isReplayed.value = false
    await hearOne()
    await answer('a', 'It runs. It is done. Next', false)
    isReplayed.value = true
    await wait(0)

    expect(spokenSoFar()).toEqual(['It runs.', 'It is done.'])
    expect(speech.silence).not.toHaveBeenCalled()
  })

  it('leave out those of another session that takes the place of this one', async () => {
    open()
    await answer('a', 'It runs. It is done.')

    entries.value = [{ kind: 'answer', key: 'z', text: 'Said in the other session.', complete: true }]
    session.value = 'chat-2' as TerminalId
    await wait(0)
    expect(speech.silence).toHaveBeenCalledOnce()
    await wait(60_000)
    expect(spokenSoFar()).toEqual(['It runs.'])
    await answer('y', 'New there.')

    expect(spokenSoFar()).toEqual(['It runs.', 'New there.'])
  })

  it('leave out those that came while the option was off, and stop when it is turned off', async () => {
    saveReadAloud(false)
    const { isReading } = open()
    await answer('a', 'Never read.')
    saveReadAloud(true)
    await wait(0)
    expect(spokenSoFar()).toEqual([])

    await answer('b', 'It runs. It is done.')
    expect(isReading.value).toBe(true)
    saveReadAloud(false)
    await wait(0)

    expect(isReading.value).toBe(false)
    expect(speech.silence).toHaveBeenCalledOnce()
    expect(spokenSoFar()).toEqual(['It runs.'])
  })

  it('wait in order until the person has finished, but not between two sentences', async () => {
    mayStart.value = false
    open()
    await answer('a', 'It runs. It is done.')
    await answer('b', 'Another answer.')
    await wait(60_000)
    expect(spokenSoFar()).toEqual([])

    mayStart.value = true
    await wait(0)
    mayStart.value = false
    await hearOne()
    await hearOne()
    await hearOne()

    expect(spokenSoFar()).toEqual(['It runs.', 'It is done.', 'Another answer.'])
  })

  it('rest the microphone before the first sentence and give it back 300 ms after the last', async () => {
    open()
    await answer('a', 'It runs. It is done.')
    expect(voice.restVoice.mock.calls).toEqual([[true]])
    expect(voice.restVoice.mock.invocationCallOrder[0]).toBeLessThan(speech.speak.mock.invocationCallOrder[0]!)

    await hearOne()
    await hearOne()
    await wait(299)
    expect(voice.restVoice.mock.calls).toEqual([[true]])
    await wait(1)

    expect(voice.restVoice.mock.calls).toEqual([[true], [false]])
  })

  it('give the microphone back while the next sentence takes long, and ask again before they go on', async () => {
    const { isReading } = open()
    await answer('a', 'It runs. It is do', false)
    await hearOne()
    await wait(2_000)
    expect(voice.restVoice.mock.calls).toEqual([[true], [false]])
    expect(isReading.value).toBe(false)

    mayStart.value = false
    await answer('a', 'It runs. It is done.')
    expect(spokenSoFar()).toEqual(['It runs.'])
    mayStart.value = true
    await wait(0)

    expect(spokenSoFar()).toEqual(['It runs.', 'It is done.'])
    expect(voice.restVoice.mock.calls).toEqual([[true], [false], [true]])
  })

  it('give the microphone back at once when what is left is only to be seen', async () => {
    open()
    await answer('a', 'It runs. See below.\n\n---\n\n```js\nlet', false)
    await hearOne()
    await hearOne()
    await wait(300)

    expect(spokenSoFar()).toEqual(['It runs.', 'See below.'])
    expect(voice.restVoice.mock.calls).toEqual([[true], [false]])
  })

  it('are given up on Cut in until the next message of the person', async () => {
    const { cutIn, isReading } = open()
    await person('1')
    await answer('a', 'It runs. It is done.')

    cutIn()
    expect(isReading.value).toBe(false)
    expect(speech.silence).toHaveBeenCalledOnce()
    await answer('b', 'More of the same turn.')
    await wait(60_000)
    expect(spokenSoFar()).toEqual(['It runs.'])
    expect(voice.restVoice.mock.lastCall).toEqual([false])

    await person('2')
    await answer('c', 'A new turn.')
    expect(spokenSoFar()).toEqual(['It runs.', 'A new turn.'])
  })

  it('are given up as well when the turn is stopped, from here or elsewhere', async () => {
    const { isReading } = open()
    await person('1')
    await answer('a', 'It runs. It is do', false)

    wasStopped.value = true
    isWorking.value = false
    await wait(0)
    expect(isReading.value).toBe(false)
    expect(speech.silence).toHaveBeenCalledOnce()
    await wait(60_000)

    expect(spokenSoFar()).toEqual(['It runs.'])
  })

  it('are silenced when the panel closes', async () => {
    open()
    await answer('a', 'It runs. It is done.')

    scope.stop()
    await wait(300)

    expect(speech.silence).toHaveBeenCalledOnce()
    expect(voice.restVoice.mock.lastCall).toEqual([false])
  })

  it('say what went wrong, and try again with the next message', async () => {
    const { problem, isReading } = open()
    await person('1')
    await answer('a', 'It runs. It is done.')

    speech.emit({ kind: 'failed', text: 'macOS stopped the voice.' })
    await wait(300)
    expect(problem.value).toBe('macOS stopped the voice.')
    expect(isReading.value).toBe(false)
    expect(spokenSoFar()).toEqual(['It runs.'])
    expect(voice.restVoice.mock.lastCall).toEqual([false])

    await person('2')
    await answer('b', 'A new turn.')
    expect(problem.value).toBeNull()
    expect(spokenSoFar()).toEqual(['It runs.', 'A new turn.'])
  })

  it('wait while a sample plays, then begin again from the sentence it interrupted', async () => {
    const { isReading } = open()
    const reader = useReaderStore()
    await answer('a', 'It runs. It is done.')

    void reader.read({ reader: 'sample', id: 'en-US', utterance: { text: 'A sample.', language: 'en-US', speed: '1' } })
    reader.finish('sample')
    await wait(0)
    expect(isReading.value).toBe(false)
    await hearOne()

    expect(spokenSoFar()).toEqual(['It runs.', 'A sample.', 'It runs.'])
    expect(isReading.value).toBe(true)
  })

  it('are not read on a machine that cannot speak', async () => {
    delete window.rekallDesktop
    const { isReading } = open()

    await answer('a', 'It runs.')

    expect(isReading.value).toBe(false)
  })

  describe('a request for approval', () => {
    it.each([
      ['en-US', 'A request is waiting for you.'],
      ['it-IT', "C'è una richiesta che ti aspetta."]
    ] as const)('is announced in %s after the sentence being read, once', async (language, announcement) => {
      saveVoiceLanguage(language)
      open()
      await answer('a', 'Uno. Due.')

      requestId.value = 'r-1'
      await wait(0)
      expect(spokenSoFar()).toEqual(['Uno.'])
      await hearOne()
      await hearOne()
      await hearOne()
      await wait(60_000)

      expect(spokenSoFar()).toEqual(['Uno.', announcement, 'Due.'])
    })

    it('is announced each time a new one arrives, never one that was there on opening', async () => {
      requestId.value = 'r-1'
      open()
      await wait(60_000)
      expect(spokenSoFar()).toEqual([])

      requestId.value = 'r-2'
      await wait(0)
      await hearOne()
      requestId.value = null
      await wait(0)
      requestId.value = 'r-3'
      await wait(0)

      expect(spokenSoFar()).toHaveLength(2)
    })

    it('is not announced once it has been answered', async () => {
      open()
      await answer('a', 'Uno. Due.')
      requestId.value = 'r-1'
      await wait(0)
      requestId.value = null
      await hearOne()

      expect(spokenSoFar()).toEqual(['Uno.', 'Due.'])
    })

    it('waits, after Cut in, until the person has said something', async () => {
      const { cutIn } = open()
      await answer('a', 'Uno. Due.')
      requestId.value = 'r-1'
      await wait(0)

      cutIn()
      await wait(60_000)
      expect(spokenSoFar()).toEqual(['Uno.'])
      mayStart.value = false
      await wait(1_000)
      mayStart.value = true
      await wait(0)

      expect(spokenSoFar()).toEqual(['Uno.', 'A request is waiting for you.'])
    })

    it('is not repeated when it is cut in', async () => {
      const { cutIn } = open()
      requestId.value = 'r-1'
      await wait(0)

      cutIn()
      mayStart.value = false
      await wait(0)
      mayStart.value = true
      await wait(0)

      expect(spokenSoFar()).toEqual(['A request is waiting for you.'])
    })
  })

  describe('where the voice is', () => {
    it('follows the sentence that has started, and stays on it until the next one', async () => {
      const { spoken } = open()
      await answer('a', 'It runs. See https://a.b/c.\n\n- An item')
      expect(spoken.value).toBeNull()

      speech.emit({ kind: 'started' })
      expect(spoken.value).toEqual({ kind: 'sentence', answer: 'a', shown: ['It runs.'] })
      speech.emit({ kind: 'finished' })
      await wait(0)
      expect(spoken.value).toEqual({ kind: 'sentence', answer: 'a', shown: ['It runs.'] })
      speech.emit({ kind: 'started' })
      expect(spoken.value).toEqual({ kind: 'sentence', answer: 'a', shown: ['It runs.', 'See https://a.b/c.'] })
    })

    it('is on the request while it announces it, and nowhere when it is over', async () => {
      const { spoken } = open()
      requestId.value = 'r-1'
      await wait(0)
      speech.emit({ kind: 'started' })
      expect(spoken.value).toEqual({ kind: 'request' })

      speech.emit({ kind: 'finished' })
      await wait(0)
      expect(spoken.value).toBeNull()
    })
  })

  describe('the answers that need no mark', () => {
    it('are those being read and those read to their end', async () => {
      const { heardAnswers } = open()
      await answer('a', 'It runs.')
      await answer('b', '```js\nonly = code\n```')
      expect([...heardAnswers.value]).toEqual(['a'])

      await hearOne()
      expect([...heardAnswers.value]).toEqual(['a'])
    })

    it('do not include one that was cut in', async () => {
      const { heardAnswers, cutIn } = open()
      await answer('a', 'It runs.')
      await hearOne()
      await answer('b', 'It is done. Next?')

      cutIn()

      expect([...heardAnswers.value]).toEqual(['a'])
    })
  })
})
