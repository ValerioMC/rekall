import { computed, onUnmounted, ref, watch } from 'vue'
import { ApiError } from '@/api/client'
import { SESSION_PROVIDER_LABEL, type SessionProvider } from '@/features/claude/model/session-provider'
import {
  cancelVoiceSession,
  finishVoiceSession,
  startVoiceSession,
  transcribeVoiceChunk
} from '@/features/voice/api/voice.api'
import {
  composeDictatedText,
  joinTranscriptChunks,
  type DictationJoinMode
} from '@/features/voice/lib/dictation-text'
import {
  createBrowserVoiceRecorder,
  isVoiceCaptureSupported,
  type VoiceRecorder,
  type VoiceRecorderFactory
} from '@/features/voice/lib/voice-recorder'
import { voiceLanguageBadge, type VoiceLanguage, type VoiceSelection } from '@/features/voice/model/voice'
import { useVoiceSettingsStore } from '@/features/voice/store/voiceSettings.store'

export type DictationPhase =
  | 'idle'
  | 'unconfigured'
  | 'requesting_permission'
  | 'listening'
  | 'refining'
  | 'notice'
  | 'error'

export type DictationErrorKind =
  | 'unsupported'
  | 'permission_denied'
  | 'prerequisite_missing'
  | 'no_speech'
  | 'provider'

export interface UseVoiceDictationOptions {
  readonly getText: () => string
  readonly setText: (value: string) => void
  readonly joinMode: DictationJoinMode
  readonly contextKey?: () => string
  readonly onTextCommitted?: () => void
  readonly createRecorder?: VoiceRecorderFactory
  readonly isSupported?: () => boolean
}

const PERMISSION_DENIED_MESSAGE =
  'Microphone permission denied. Allow it in your operating system’s privacy settings (macOS: System Settings → Privacy & Security → Microphone); you can keep typing.'

function classifyStartError(error: unknown): { kind: DictationErrorKind; message: string } {
  if (error instanceof DOMException) {
    if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError' || error.name === 'SecurityError') {
      return {
        kind: 'permission_denied',
        message: PERMISSION_DENIED_MESSAGE
      }
    }
    if (error.name === 'NotFoundError' || error.name === 'DevicesNotFoundError') {
      return {
        kind: 'unsupported',
        message: 'No microphone was found on this machine. You can keep typing.'
      }
    }
  }
  if (error instanceof ApiError) {
    const lower = error.message.toLowerCase()
    if (lower.includes('whisper') || lower.includes('ggml-') || lower.includes('prerequisite')) {
      return { kind: 'prerequisite_missing', message: error.message }
    }
    return { kind: 'provider', message: error.message }
  }
  if (error instanceof Error) {
    const lower = error.message.toLowerCase()
    if (lower.includes('permission') || lower.includes('denied') || lower.includes('notallowed')) {
      return {
        kind: 'permission_denied',
        message: PERMISSION_DENIED_MESSAGE
      }
    }
    if (lower.includes('not supported')) {
      return { kind: 'unsupported', message: error.message }
    }
    return { kind: 'provider', message: error.message }
  }
  return { kind: 'provider', message: 'Voice dictation could not start.' }
}

export function useVoiceDictation(options: UseVoiceDictationOptions) {
  const voiceStore = useVoiceSettingsStore()
  const recorderFactory = options.createRecorder ?? createBrowserVoiceRecorder
  const checkSupported = options.isSupported ?? isVoiceCaptureSupported

  const phase = ref<DictationPhase>('idle')
  const errorKind = ref<DictationErrorKind | null>(null)
  const statusMessage = ref<string | null>(null)
  const elapsedSeconds = ref(0)
  const audioLevel = ref(0)
  const detectedLanguage = ref<VoiceLanguage | null>(null)
  const activeSelection = ref<VoiceSelection | null>(null)

  let runId = 0
  let activeSessionId: string | null = null
  let activeRecorder: VoiceRecorder | null = null
  let activeController: AbortController | null = null
  let elapsedTimer: ReturnType<typeof setInterval> | null = null
  let chunkChain: Promise<void> = Promise.resolve()
  let prefixSnapshot = ''
  let chunkTexts: string[] = []

  const isActive = computed(
    () =>
      phase.value === 'requesting_permission' ||
      phase.value === 'listening' ||
      phase.value === 'refining'
  )

  const languageBadge = computed(() => {
    const selected = activeSelection.value?.language ?? voiceStore.selection.language
    return voiceLanguageBadge(selected, detectedLanguage.value)
  })

  const providerSummary = computed(() => {
    const current = activeSelection.value ?? voiceStore.selection
    if (!current.provider) return ''
    const label = SESSION_PROVIDER_LABEL[current.provider]
    return current.effort ? `${label} · effort ${capitalize(current.effort)}` : label
  })

  function stopElapsedTimer(): void {
    if (elapsedTimer) {
      clearInterval(elapsedTimer)
      elapsedTimer = null
    }
  }

  function releaseRuntime(): void {
    stopElapsedTimer()
    if (activeRecorder) {
      activeRecorder.abort()
      activeRecorder = null
    }
    if (activeController) {
      activeController.abort()
      activeController = null
    }
    audioLevel.value = 0
  }

  function applyLiveText(dictated: string): void {
    const next = composeDictatedText(prefixSnapshot, dictated, options.joinMode)
    options.setText(next)
    options.onTextCommitted?.()
  }

  function enqueueChunk(currentRun: number, wav: ArrayBuffer): void {
    chunkChain = chunkChain.then(async () => {
      if (currentRun !== runId || !activeSessionId || !activeController) return
      try {
        const result = await transcribeVoiceChunk(activeSessionId, wav, activeController.signal)
        if (currentRun !== runId) return
        if (result.detectedLanguage) detectedLanguage.value = result.detectedLanguage
        if (result.text.trim()) {
          chunkTexts.push(result.text.trim())
          applyLiveText(joinTranscriptChunks(chunkTexts))
        }
      } catch (failure: unknown) {
        if (currentRun !== runId) return
        if (failure instanceof DOMException && failure.name === 'AbortError') return
        const classified = classifyStartError(failure)
        cancelInternal(false)
        phase.value = 'error'
        errorKind.value = classified.kind
        statusMessage.value = classified.message
      }
    })
  }

  async function start(): Promise<void> {
    if (isActive.value) return
    voiceStore.refreshFromStorage()

    const snapshot: VoiceSelection = { ...voiceStore.selection }
    if (!snapshot.provider) {
      phase.value = 'unconfigured'
      errorKind.value = null
      statusMessage.value = null
      return
    }

    if (!checkSupported()) {
      phase.value = 'error'
      errorKind.value = 'unsupported'
      statusMessage.value = 'Microphone capture is not supported in this browser or WebView.'
      return
    }

    const currentRun = ++runId
    activeSelection.value = snapshot
    detectedLanguage.value = snapshot.language === 'auto' ? null : snapshot.language
    prefixSnapshot = options.getText()
    chunkTexts = []
    elapsedSeconds.value = 0
    audioLevel.value = 0
    errorKind.value = null
    statusMessage.value = null
    chunkChain = Promise.resolve()

    const controller = new AbortController()
    activeController = controller
    phase.value = 'requesting_permission'

    const recorder = recorderFactory({
      onChunk: (wav) => enqueueChunk(currentRun, wav),
      onLevel: (level) => {
        if (currentRun === runId && phase.value === 'listening') {
          audioLevel.value = level
        }
      },
      onMaxDuration: () => {
        if (currentRun === runId && phase.value === 'listening') {
          void stop()
        }
      }
    })
    activeRecorder = recorder

    try {
      await recorder.start()
      if (currentRun !== runId) {
        recorder.abort()
        return
      }

      const session = await startVoiceSession(
        {
          provider: snapshot.provider as SessionProvider,
          model: snapshot.model,
          effort: snapshot.effort,
          language: snapshot.language
        },
        controller.signal
      )
      if (currentRun !== runId) {
        recorder.abort()
        void cancelVoiceSession(session.sessionId).catch(() => undefined)
        return
      }

      activeSessionId = session.sessionId
      if (session.language !== 'auto') {
        detectedLanguage.value = session.language
      }
      phase.value = 'listening'
      elapsedTimer = setInterval(() => {
        if (currentRun !== runId || phase.value !== 'listening') {
          stopElapsedTimer()
          return
        }
        elapsedSeconds.value = Math.min(60, elapsedSeconds.value + 1)
      }, 1000)
    } catch (failure: unknown) {
      if (currentRun !== runId) return
      if (failure instanceof DOMException && failure.name === 'AbortError') return
      releaseRuntime()
      const classified = classifyStartError(failure)
      phase.value = 'error'
      errorKind.value = classified.kind
      statusMessage.value = classified.message
    }
  }

  async function stop(): Promise<void> {
    if (phase.value !== 'listening') return
    const currentRun = runId
    const sessionId = activeSessionId
    const controller = activeController
    stopElapsedTimer()
    audioLevel.value = 0

    const finalWav = activeRecorder?.stop() ?? null
    activeRecorder = null

    if (!sessionId || !controller) {
      phase.value = 'idle'
      return
    }

    phase.value = 'refining'

    try {
      await chunkChain
      if (currentRun !== runId) return

      const finished = await finishVoiceSession(sessionId, finalWav, controller.signal)
      if (currentRun !== runId) return

      activeSessionId = null
      activeController = null
      if (finished.detectedLanguage) detectedLanguage.value = finished.detectedLanguage

      const liveRaw = joinTranscriptChunks(chunkTexts)
      const finalText = finished.text.trim()

      if (finished.formattingApplied === false) {
        const preserved = liveRaw || finalText
        if (preserved) applyLiveText(preserved)
        phase.value = 'notice'
        errorKind.value = null
        statusMessage.value =
          'Refinement skipped: kept the original transcript to preserve exact words.'
        return
      }

      const chosen = finalText || liveRaw
      if (!chosen) {
        phase.value = 'error'
        errorKind.value = 'no_speech'
        statusMessage.value = 'No speech was detected. Try speaking closer to the microphone.'
        return
      }

      applyLiveText(chosen)
      phase.value = 'idle'
      errorKind.value = null
      statusMessage.value = null
    } catch (failure: unknown) {
      if (currentRun !== runId) return
      if (failure instanceof DOMException && failure.name === 'AbortError') return
      activeSessionId = null
      activeController = null
      const classified = classifyStartError(failure)
      phase.value = 'error'
      errorKind.value = classified.kind
      statusMessage.value = classified.message
    }
  }

  function cancelInternal(restorePrefix: boolean): void {
    const sessionToCancel = activeSessionId
    runId += 1
    activeSessionId = null
    releaseRuntime()
    if (sessionToCancel) {
      void cancelVoiceSession(sessionToCancel).catch(() => undefined)
    }
    if (restorePrefix && chunkTexts.length > 0) {
      options.setText(prefixSnapshot)
      options.onTextCommitted?.()
    }
    chunkTexts = []
    phase.value = 'idle'
    errorKind.value = null
    statusMessage.value = null
  }

  function cancel(): void {
    cancelInternal(true)
  }

  function dismiss(): void {
    if (isActive.value) return
    phase.value = 'idle'
    errorKind.value = null
    statusMessage.value = null
  }

  function toggle(): void {
    if (phase.value === 'listening') {
      void stop()
    } else if (!isActive.value) {
      void start()
    }
  }

  watch(
    () => voiceStore.selectionKey,
    () => {
      if (isActive.value) {
        cancelInternal(true)
      } else if (phase.value === 'unconfigured' && voiceStore.isConfigured) {
        phase.value = 'idle'
      }
    }
  )

  if (options.contextKey) {
    watch(options.contextKey, () => {
      if (isActive.value) {
        cancelInternal(false)
      } else if (phase.value !== 'idle') {
        phase.value = 'idle'
        errorKind.value = null
        statusMessage.value = null
      }
    })
  }

  onUnmounted(() => {
    if (isActive.value || activeSessionId) {
      cancelInternal(false)
    }
  })

  return {
    phase,
    errorKind,
    statusMessage,
    elapsedSeconds,
    audioLevel,
    detectedLanguage,
    isActive,
    languageBadge,
    providerSummary,
    start,
    stop,
    cancel,
    dismiss,
    toggle
  }
}

export type VoiceDictationController = ReturnType<typeof useVoiceDictation>

function capitalize(value: string): string {
  if (!value) return value
  return value.charAt(0).toUpperCase() + value.slice(1)
}
