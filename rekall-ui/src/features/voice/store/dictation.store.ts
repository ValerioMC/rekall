import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { writeIntoFocusedField } from '@/features/voice/lib/dictation-field'
import {
  CAPTURE_UNSUPPORTED,
  classifyDictationFailure,
  type DictationFailure
} from '@/features/voice/lib/dictation-failure'
import { createDictationSession, type DictationSession } from '@/features/voice/lib/dictation-session'
import {
  createBrowserVoiceRecorder,
  isVoiceCaptureSupported,
  type VoiceRecorder
} from '@/features/voice/lib/voice-recorder'
import { useVoiceSettingsStore } from '@/features/voice/store/voiceSettings.store'

export type DictationPhase = 'idle' | 'unconfigured' | 'requesting_permission' | 'listening' | 'error'

interface DictationRun {
  readonly controller: AbortController
  readonly session: DictationSession
  readonly recorder: VoiceRecorder
  transcribed: Promise<void>
}

/** The one dictation of the console: it stays on until stopped and writes into whatever field has focus. */
export const useDictationStore = defineStore('dictation', () => {
  const voiceStore = useVoiceSettingsStore()

  const phase = ref<DictationPhase>('idle')
  const failure = ref<DictationFailure | null>(null)
  const elapsedSeconds = ref(0)
  const audioLevel = ref(0)
  const isOn = computed(() => phase.value === 'requesting_permission' || phase.value === 'listening')

  let current: DictationRun | null = null
  let elapsedTimer: ReturnType<typeof setInterval> | undefined

  function show(next: DictationPhase, problem: DictationFailure | null = null): void {
    clearInterval(elapsedTimer)
    audioLevel.value = 0
    phase.value = next
    failure.value = problem
  }

  function discard(run: DictationRun): void {
    run.controller.abort()
    run.recorder.abort()
    void run.session.close()
  }

  function fail(run: DictationRun, cause: unknown): void {
    if (run.controller.signal.aborted) return
    discard(run)
    if (current !== null && current !== run) return
    current = null
    show('error', classifyDictationFailure(cause))
  }

  function transcribe(run: DictationRun, wav: ArrayBuffer): void {
    run.transcribed = run.transcribed
      .then(async () => {
        if (!run.controller.signal.aborted) writeIntoFocusedField(await run.session.transcribe(wav))
      })
      .catch((cause: unknown) => fail(run, cause))
  }

  function createRun(): DictationRun | null {
    const { provider } = voiceStore.selection
    if (!provider) return null
    const controller = new AbortController()
    const run: DictationRun = {
      controller,
      session: createDictationSession({ ...voiceStore.selection, provider }, controller.signal),
      recorder: createBrowserVoiceRecorder({
        onChunk: (wav) => transcribe(run, wav),
        onLevel: (level) => {
          if (current === run && phase.value === 'listening') audioLevel.value = level
        }
      }),
      transcribed: Promise.resolve()
    }
    return run
  }

  async function start(): Promise<void> {
    if (isOn.value) return
    voiceStore.refreshFromStorage()
    if (!voiceStore.isConfigured) return show('unconfigured')
    if (!isVoiceCaptureSupported()) return show('error', CAPTURE_UNSUPPORTED)

    const run = createRun()!
    current = run
    elapsedSeconds.value = 0
    show('requesting_permission')
    try {
      await run.recorder.start()
      await run.session.open()
    } catch (cause: unknown) {
      return fail(run, cause)
    }
    if (current !== run) return discard(run)
    show('listening')
    elapsedTimer = setInterval(() => (elapsedSeconds.value += 1), 1000)
  }

  /** Ends at once; words already spoken are still written when their transcription returns. */
  function stop(): void {
    const run = current
    if (!run) return
    current = null
    if (phase.value !== 'listening') {
      discard(run)
      return show('idle')
    }
    const tail = run.recorder.stop()
    if (tail) transcribe(run, tail)
    void run.transcribed.then(() => run.session.close())
    show('idle')
  }

  function dismiss(): void {
    if (!isOn.value) show('idle')
  }

  watch(
    () => voiceStore.selectionKey,
    () => {
      if (isOn.value) stop()
      else if (voiceStore.isConfigured) dismiss()
    }
  )

  return { phase, failure, elapsedSeconds, audioLevel, isOn, start, stop, dismiss }
})
