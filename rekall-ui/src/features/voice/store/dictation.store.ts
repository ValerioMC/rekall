import { computed, shallowRef, ref } from 'vue'
import { defineStore } from 'pinia'
import { nativeVoice } from '@/features/voice/api/voice.api'
import { focusedDictationField, writeIntoField, writeIntoFocusedField, type DictationField } from '@/features/voice/lib/dictation-field'
import { readVoiceLanguage, saveVoiceLanguage } from '@/features/voice/lib/voice-storage'
import { VOICE_LANGUAGES, type DictationDestination, type VoiceEvent } from '@/features/voice/model/voice'

type DictationPhase = 'idle' | 'starting' | 'downloading' | 'listening' | 'finishing' | 'error'

interface DictationRun {
  ready: Promise<void>
  stop: () => Promise<void>
  destination: DictationDestination | null
  finalTarget: DictationField | null
}

export const useDictationStore = defineStore('dictation', () => {
  const language = computed(readVoiceLanguage)
  const phase = ref<DictationPhase>('idle')
  const failure = ref('')
  const provisional = ref('')
  const elapsedSeconds = ref(0)
  let elapsedTimer: ReturnType<typeof setInterval> | undefined
  const current = shallowRef<DictationRun | null>(null)
  const isOn = computed(() => current.value !== null)
  const destinationName = computed(() => current.value?.destination?.name ?? null)

  function end(problem = ''): void {
    clearInterval(elapsedTimer)
    current.value = null
    provisional.value = ''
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

  async function start(destination?: DictationDestination): Promise<void> {
    const voice = nativeVoice()
    if (!voice || isOn.value) return
    const run: DictationRun = {
      ready: Promise.resolve(),
      stop: voice.stopVoice,
      destination: destination ?? null,
      finalTarget: null
    }
    current.value = run
    elapsedSeconds.value = 0
    phase.value = 'starting'
    failure.value = ''
    try {
      run.ready = voice.startVoice(language.value, (event) => receive(run, event))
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
    try {
      await run.ready
      if (current.value === run) await run.stop()
    } catch (cause) {
      fail(run, cause)
    }
  }

  function fail(run: DictationRun, cause: unknown): void {
    if (current.value === run) end(cause instanceof Error ? cause.message : String(cause))
  }

  function selectLanguage(value: string): boolean {
    const selected = VOICE_LANGUAGES.find((language) => language.value === value)
    return !isOn.value && selected !== undefined && saveVoiceLanguage(selected.value)
  }

  function dismiss(): void {
    if (!isOn.value) end()
  }

  return { language, phase, failure, provisional, elapsedSeconds, isOn, destinationName, start, stop, dismiss, selectLanguage }
})
