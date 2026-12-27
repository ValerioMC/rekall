import { computed, onScopeDispose, readonly, ref, shallowRef, watch, type ComputedRef, type Ref } from 'vue'
import {
  answersInTurns,
  currentTurn,
  readableAnswer,
  requestLine,
  type ReadableAnswer,
  type SpokenLine,
  type SpokenPlace
} from '@/features/talk/lib/spoken-lines'
import type { TalkEntry } from '@/features/talk/lib/talk-entries'
import { nativeSpeech } from '@/features/voice/api/speech.api'
import { isReadAloudOn, readSpeakerId, readSpeechSpeed, readVoiceLanguage } from '@/features/voice/lib/voice-storage'
import type { Reading } from '@/features/voice/model/speech'
import type { VoiceLanguage } from '@/features/voice/model/voice'
import { useReaderStore } from '@/features/voice/store/reader.store'
import type { ProjectId, TerminalId } from '@/model/branded'

const READER = 'talk'

export interface SpokenAnswerSources {
  readonly projectId: () => ProjectId
  readonly session: () => TerminalId
  readonly isReplayed: () => boolean
  readonly isWorking: () => boolean
  readonly wasStopped: () => boolean
  readonly entries: () => readonly TalkEntry[]
  readonly requestId: () => string | null
  readonly mayStart: () => boolean
}

export interface SpokenAnswers {
  readonly aloudIn: ComputedRef<VoiceLanguage | null>
  readonly isReading: ComputedRef<boolean>
  readonly spoken: Readonly<Ref<SpokenPlace | null>>
  readonly heardAnswers: ComputedRef<ReadonlySet<string>>
  readonly problem: ComputedRef<string | null>
  cutIn: () => void
}

interface Scene {
  readonly next: SpokenLine | null
  readonly mayGrow: boolean
  readonly isSpeaking: boolean
  readonly mayStart: boolean
}

export function useSpokenAnswers(talk: SpokenAnswerSources): SpokenAnswers {
  const reader = useReaderStore()
  const canSpeak = nativeSpeech() !== null
  const replayed = ref<TerminalId | null>(null)
  const passedOver = shallowRef<ReadonlySet<string>>(new Set())
  const givenUpTurn = ref<string | null>(null)
  const linesSaid = shallowRef<ReadonlySet<string>>(new Set())
  const readToEnd = shallowRef<ReadonlySet<string>>(new Set())
  const spoken = shallowRef<SpokenPlace | null>(null)
  const personHasFloor = ref(false)
  let current: SpokenLine | null = null

  const aloudIn = computed(() => (canSpeak && isReadAloudOn(talk.projectId()) ? spokenLanguage() : null))
  const followed = computed(() => (aloudIn.value !== null && replayed.value === talk.session() ? replayed.value : null))
  const isReading = computed(() => reader.reading?.reader === READER)
  const answers = computed<readonly ReadableAnswer[]>(() => {
    if (followed.value === null) return []
    return answersInTurns(talk.entries())
      .filter(({ key, turn }) => !passedOver.value.has(key) && turn !== givenUpTurn.value)
      .map((answer) => readableAnswer(answer, !answer.complete && talk.isWorking(), spokenLanguage()))
  })
  const scene = computed<Scene>(() => {
    const requestId = followed.value === null ? null : talk.requestId()
    const request = requestId === null ? [] : [requestLine(requestId, spokenLanguage())]
    const lines = [...request, ...answers.value.flatMap((answer) => answer.lines)]
    return {
      next: lines.find(({ id }) => !linesSaid.value.has(id)) ?? null,
      mayGrow: answers.value.some(({ isWhole }) => !isWhole),
      isSpeaking: reader.isSpeaking,
      mayStart: isReading.value || (talk.mayStart() && !personHasFloor.value)
    }
  })

  function advance({ next, mayGrow, isSpeaking, mayStart }: Scene): void {
    setAsideReadAnswers()
    if (next === null && !mayGrow) reader.finish(READER)
    if (next !== null && !isSpeaking && mayStart) say(next)
  }

  function spokenLanguage(): VoiceLanguage {
    return readVoiceLanguage(talk.projectId())
  }

  function say(line: SpokenLine): void {
    const language = spokenLanguage()
    const voiceId = readSpeakerId(language, talk.projectId()) ?? undefined
    current = line
    void reader.read({
      reader: READER,
      id: line.id,
      utterance: { text: line.text, language, voiceId, speed: readSpeechSpeed(talk.projectId()) }
    })
  }

  function setAsideReadAnswers(): void {
    const finished = answers.value.filter(({ isWhole, lines }) => isWhole && lines.every(({ id }) => linesSaid.value.has(id)))
    if (finished.length === 0) return
    readToEnd.value = new Set([...readToEnd.value, ...keysWithWords(finished)])
    passedOver.value = new Set([...passedOver.value, ...finished.map(({ key }) => key)])
  }

  function hear(reading: Reading | null): void {
    if (reading?.reader !== READER) spoken.value = null
    else if (reading.stage === 'started') spoken.value = current?.place ?? null
    else if (reading.stage === 'ended') markSaid(reading.sentenceId)
  }

  function markSaid(id: string): void {
    linesSaid.value = new Set([...linesSaid.value, id])
  }

  function passOverAnswers(): void {
    passedOver.value = new Set(answersInTurns(talk.entries()).map(({ key }) => key))
  }

  function beginAfterWhatIsThere(): void {
    const requestId = talk.requestId()
    passOverAnswers()
    givenUpTurn.value = null
    personHasFloor.value = false
    if (requestId !== null) markSaid(requestLine(requestId, spokenLanguage()).id)
  }

  function giveUpTurn(): void {
    if (current) markSaid(current.id)
    passOverAnswers()
    givenUpTurn.value = currentTurn(talk.entries())
  }

  function cutIn(): void {
    giveUpTurn()
    personHasFloor.value = personSaysNothing()
    reader.silence(READER)
  }

  function personSaysNothing(): boolean {
    return talk.mayStart() && currentTurn(talk.entries()) === givenUpTurn.value
  }

  watch(
    () => (talk.isReplayed() ? talk.session() : replayed.value),
    (session) => (replayed.value = session),
    { immediate: true, flush: 'sync' }
  )
  watch(
    followed,
    (session, before) => {
      if (before) reader.silence(READER)
      if (session) beginAfterWhatIsThere()
    },
    { immediate: true, flush: 'sync' }
  )
  watch(() => reader.reading, hear, { flush: 'sync' })
  watch(
    () => reader.failure,
    (failure) => {
      if (failure?.reader === READER) giveUpTurn()
    },
    { flush: 'sync' }
  )
  watch(talk.wasStopped, (wasStopped) => wasStopped && cutIn(), { flush: 'sync' })
  watch(personSaysNothing, (saysNothing) => (personHasFloor.value &&= saysNothing), { flush: 'sync' })
  watch(scene, advance, { immediate: true })
  onScopeDispose(() => reader.silence(READER))

  return {
    aloudIn,
    isReading,
    spoken: readonly(spoken),
    heardAnswers: computed(() => new Set([...readToEnd.value, ...keysWithWords(answers.value)])),
    problem: computed(() => (followed.value !== null && reader.failure?.reader === READER ? reader.failure.text : null)),
    cutIn
  }
}

function keysWithWords(answers: readonly ReadableAnswer[]): readonly string[] {
  return answers.filter(({ lines }) => lines.length > 0).map(({ key }) => key)
}
