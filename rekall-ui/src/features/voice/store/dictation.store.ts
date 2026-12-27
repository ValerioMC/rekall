import { computed, shallowRef, ref } from 'vue'
import { defineStore } from 'pinia'
import { nativeVoice } from '@/features/voice/api/voice.api'
import { focusedDictationField, writeIntoField, writeIntoFocusedField, type DictationField } from '@/features/voice/lib/dictation-field'
import { reasonOf } from '@/features/voice/lib/failure-reason'
import { readVoiceLanguage, saveVoiceLanguage } from '@/features/voice/lib/voice-storage'
import { QUIET_ARRIVES_AFTER_MS, VOICE_LANGUAGES, type DictationDestination, type VoiceEvent, type VoiceLanguage } from '@/features/voice/model/voice'
import type { ProjectId } from '@/model/branded'

type DictationPhase = 'idle' | 'starting' | 'downloading' | 'listening' | 'finishing' | 'error'

interface DictationRun {
  language: VoiceLanguage
  ready: Promise<void>
  rest: (resting: boolean) => Promise<void>
  stop: () => Promise<void>
  destination: DictationDestination | null
  finalTarget: DictationField | null
}

export const useDictationStore = defineStore('dictation', () => {
  const phase = ref<DictationPhase>('idle')
  const failure = ref('')
  const provisional = ref('')
  const elapsedSeconds = ref(0)
  const isSpeaking = ref(false)
  const quietSince = ref<number | null>(null)
  const isResting = ref(false)
  let elapsedTimer: ReturnType<typeof setInterval> | undefined
  const current = shallowRef<DictationRun | null>(null)
  const isOn = computed(() => current.value !== null)
  const runLanguage = computed(() => current.value?.language ?? null)
  const destinationName = computed(() => current.value?.destination?.name ?? null)

  function end(problem = ''): void {
    clearInterval(elapsedTimer)
    current.value = null
    provisional.value = ''
    isSpeaking.value = false
    quietSince.value = null
    isResting.value = false
    failure.value = problem
    phase.value = problem ? 'error' : 'idle'
  }

  function writeFinal(run: DictationRun, text: string): void {
    if (run.destination) run.destination.write(text)
    else if (phase.value === 'finishing') writeIntoField(run.finalTarget, text)
    else writeIntoFocusedField(text)
  }

  function receive(run: DictationRun, event: VoiceEvent): void {
    if (current.value !== run) return
    switch (event.kind) {
      case 'downloading':
        if (phase.value === 'starting') phase.value = 'downloading'
        break
      case 'listening':
        if (phase.value === 'starting' || phase.value === 'downloading') {
          phase.value = 'listening'
          elapsedTimer = setInterval(() => (elapsedSeconds.value += 1), 1000)
        }
        break
      case 'speaking':
        isSpeaking.value = true
        quietSince.value = null
        break
      case 'quiet':
        isSpeaking.value = false
        quietSince.value = Date.now() - QUIET_ARRIVES_AFTER_MS
        break
      case 'provisional':
        provisional.value = event.text
        break
      case 'final':
        provisional.value = ''
        writeFinal(run, event.text)
        break
      case 'finished':
        end()
        break
      case 'failed':
        end(event.text)
        break
    }
  }

  async function start(projectId: ProjectId | null = null, destination?: DictationDestination): Promise<void> {
    const voice = nativeVoice()
    if (!voice || isOn.value) return
    const run: DictationRun = {
      language: readVoiceLanguage(projectId),
      ready: Promise.resolve(),
      rest: voice.restVoice,
      stop: voice.stopVoice,
      destination: destination ?? null,
      finalTarget: null
    }
    current.value = run
    elapsedSeconds.value = 0
    phase.value = 'starting'
    failure.value = ''
    try {
      run.ready = voice.startVoice(run.language, (event) => receive(run, event))
      await run.ready
    } catch (cause) {
      fail(run, cause)
    }
  }

  async function stop(): Promise<void> {
    const run = current.value
    if (!run || phase.value === 'finishing') return
    if (!run.destination) run.finalTarget = focusedDictationField()
    clearInterval(elapsedTimer)
    phase.value = 'finishing'
    await ask(run, run.stop)
  }

  async function rest(resting: boolean): Promise<void> {
    const run = current.value
    if (!run || isResting.value === resting) return
    isResting.value = resting
    await ask(run, () => run.rest(resting))
  }

  async function ask(run: DictationRun, request: () => Promise<void>): Promise<void> {
    try {
      await run.ready
      if (current.value === run) await request()
    } catch (cause) {
      fail(run, cause)
    }
  }

  function fail(run: DictationRun, cause: unknown): void {
    if (current.value === run) end(reasonOf(cause))
  }

  function selectLanguage(value: string, projectId: ProjectId | null = null): boolean {
    const selected = VOICE_LANGUAGES.find((language) => language.value === value)
    return !isOn.value && selected !== undefined && saveVoiceLanguage(selected.value, projectId)
  }

  function dismiss(): void {
    if (!isOn.value) end()
  }

  return {
    runLanguage,
    phase,
    failure,
    provisional,
    elapsedSeconds,
    isOn,
    isSpeaking,
    quietSince,
    isResting,
    destinationName,
    start,
    rest,
    stop,
    dismiss,
    selectLanguage
  }
})
