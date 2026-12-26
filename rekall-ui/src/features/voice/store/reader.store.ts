import { computed, shallowRef, watch } from 'vue'
import { defineStore } from 'pinia'
import { nativeSpeech } from '@/features/voice/api/speech.api'
import { reasonOf } from '@/features/voice/lib/failure-reason'
import type { Reading, ReadingFailure, SentenceToRead, SpeechEvent } from '@/features/voice/model/speech'
import { useDictationStore } from '@/features/voice/store/dictation.store'

const STARTS_WITHIN_MS = 5_000
const ENDS_WITHIN_MS = 60_000
const NEXT_ARRIVES_WITHIN_MS = 2_000
const ECHO_DIES_AFTER_MS = 300

type Timer = ReturnType<typeof setTimeout>

export const useReaderStore = defineStore('reader', () => {
  const dictation = useDictationStore()
  const reading = shallowRef<Reading | null>(null)
  const failure = shallowRef<ReadingFailure | null>(null)
  const isSpeaking = computed(() => reading.value !== null && reading.value.stage !== 'ended')
  let latestRun = 0
  let isLastSentence = false
  let heardUntil = 0
  let keepsMicrophone = false
  let limit: Timer | undefined
  let echo: Timer | undefined

  async function read({ reader, id, utterance }: SentenceToRead): Promise<void> {
    const speech = nativeSpeech()
    if (!speech) return
    if (isSpeaking.value) void hush(reader)
    const run = (latestRun += 1)
    isLastSentence = false
    failure.value = null
    reading.value = { reader, sentenceId: id, stage: 'asked' }
    after(STARTS_WITHIN_MS, () => fail('The voice did not start.'))
    await restMicrophone()
    if (run !== latestRun) return
    try {
      await speech.speak(utterance, (event) => receive(run, event))
    } catch (cause) {
      if (run === latestRun) fail(reasonOf(cause))
    }
  }

  function receive(run: number, event: SpeechEvent): void {
    if (run !== latestRun) return
    switch (event.kind) {
      case 'started':
        reach('started')
        after(ENDS_WITHIN_MS, () => fail('The voice did not finish the sentence.'))
        break
      case 'finished':
        heardUntil = Date.now()
        reach('ended')
        after(NEXT_ARRIVES_WITHIN_MS, end)
        if (isLastSentence) end()
        break
      case 'silenced':
        end()
        break
      case 'failed':
        fail(event.text)
        break
    }
  }

  function finish(reader: string): void {
    if (reading.value?.reader !== reader) return
    isLastSentence = true
    if (!isSpeaking.value) end()
  }

  function silence(reader: string): void {
    if (failure.value?.reader === reader) failure.value = null
    if (reading.value?.reader !== reader) return
    if (isSpeaking.value) void hush(reader)
    end()
  }

  function fail(text: string): void {
    const failed = reading.value
    if (!failed) return
    void hush(failed.reader)
    end()
    failure.value = { reader: failed.reader, text }
  }

  function end(): void {
    clearTimeout(limit)
    latestRun += 1
    if (isSpeaking.value) heardUntil = Date.now()
    reading.value = null
    listenOnceEchoDies()
  }

  async function hush(reader: string): Promise<void> {
    try {
      await nativeSpeech()?.silence()
    } catch (cause) {
      failure.value = { reader, text: reasonOf(cause) }
    }
  }

  function reach(stage: Reading['stage']): void {
    if (reading.value) reading.value = { ...reading.value, stage }
  }

  function after(ms: number, act: () => void): void {
    clearTimeout(limit)
    limit = setTimeout(act, ms)
  }

  async function restMicrophone(): Promise<void> {
    clearTimeout(echo)
    keepsMicrophone = true
    const isAtRest = dictation.rest(true)
    if (dictation.phase === 'listening') await isAtRest
  }

  function listenOnceEchoDies(): void {
    const echoLasts = heardUntil + ECHO_DIES_AFTER_MS - Date.now()
    clearTimeout(echo)
    if (echoLasts > 0) echo = setTimeout(listen, echoLasts)
    else listen()
  }

  function listen(): void {
    keepsMicrophone = false
    void dictation.rest(false)
  }

  watch(
    () => dictation.isOn,
    (isOn) => {
      if (isOn && keepsMicrophone) void dictation.rest(true)
    }
  )

  return { reading, failure, isSpeaking, read, finish, silence }
})
