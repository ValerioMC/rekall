import {
  VOICE_SAMPLE_RATE,
  computeRms,
  concatInt16Arrays,
  downsamplePcm,
  encodeWav16kMono
} from '@/features/voice/lib/wav-encoder'

export const MAX_SESSION_DURATION_MS = 60_000
const SPEECH_RMS_THRESHOLD = 0.012
const PAUSE_COMMIT_MS = 650
const MIN_CHUNK_MS = 700
const MAX_CHUNK_MS = 3_500
const MIN_FINAL_CHUNK_MS = 120

export interface VoiceRecorderCallbacks {
  readonly onChunk: (wav: ArrayBuffer) => void
  readonly onLevel: (level: number) => void
  readonly onMaxDuration: () => void
}

export interface VoiceRecorder {
  start(): Promise<void>
  stop(): ArrayBuffer | null
  abort(): void
}

export type VoiceRecorderFactory = (callbacks: VoiceRecorderCallbacks) => VoiceRecorder

interface AudioContextConstructor {
  new (): AudioContext
}

function resolveAudioContextCtor(): AudioContextConstructor | null {
  if (typeof window === 'undefined') return null
  const candidate =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: AudioContextConstructor }).webkitAudioContext
  return typeof candidate === 'function' ? candidate : null
}

export function isVoiceCaptureSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices?.getUserMedia === 'function' &&
    resolveAudioContextCtor() !== null
  )
}

function stopMediaStream(stream: MediaStream | null): void {
  if (!stream) return
  for (const track of stream.getTracks()) {
    try {
      track.stop()
    } catch {
      // Best-effort track cleanup.
    }
  }
}

export function createBrowserVoiceRecorder(callbacks: VoiceRecorderCallbacks): VoiceRecorder {
  let stream: MediaStream | null = null
  let context: AudioContext | null = null
  let sourceNode: MediaStreamAudioSourceNode | null = null
  let processorNode: ScriptProcessorNode | null = null
  let silentGain: GainNode | null = null
  let aborted = false
  let stopped = false
  let maxDurationFired = false

  let bufferedChunks: Int16Array[] = []
  let bufferedSamples = 0
  let totalSamples = 0
  let speechDetectedInChunk = false
  let silenceSamples = 0

  function cleanupAudio(): void {
    if (processorNode) {
      processorNode.onaudioprocess = null
      try {
        processorNode.disconnect()
      } catch {
        // Ignore disconnect errors on already-closed nodes.
      }
      processorNode = null
    }
    if (sourceNode) {
      try {
        sourceNode.disconnect()
      } catch {
        // Ignore disconnect errors.
      }
      sourceNode = null
    }
    if (silentGain) {
      try {
        silentGain.disconnect()
      } catch {
        // Ignore disconnect errors.
      }
      silentGain = null
    }
    stopMediaStream(stream)
    stream = null
    if (context) {
      const closing = context
      context = null
      void closing.close().catch(() => undefined)
    }
  }

  function flushChunk(minSamples: number): ArrayBuffer | null {
    if (bufferedSamples < minSamples) {
      bufferedChunks = []
      bufferedSamples = 0
      speechDetectedInChunk = false
      silenceSamples = 0
      return null
    }
    const merged = concatInt16Arrays(bufferedChunks)
    bufferedChunks = []
    bufferedSamples = 0
    speechDetectedInChunk = false
    silenceSamples = 0
    return encodeWav16kMono(merged, VOICE_SAMPLE_RATE)
  }

  return {
    async start(): Promise<void> {
      if (!isVoiceCaptureSupported()) {
        throw new Error('Microphone capture is not supported in this browser or WebView.')
      }
      const AudioCtor = resolveAudioContextCtor()!
      const acquired = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true
        }
      })

      if (aborted || stopped) {
        stopMediaStream(acquired)
        return
      }

      stream = acquired
      context = new AudioCtor()
      if (context.state === 'suspended') {
        await context.resume().catch(() => undefined)
      }
      if (aborted || stopped) {
        cleanupAudio()
        return
      }

      sourceNode = context.createMediaStreamSource(stream)
      processorNode = context.createScriptProcessor(4096, 1, 1)
      silentGain = context.createGain()
      silentGain.gain.value = 0

      const inputSampleRate = context.sampleRate || 48_000
      const minChunkSamples = Math.round((MIN_CHUNK_MS / 1000) * VOICE_SAMPLE_RATE)
      const maxChunkSamples = Math.round((MAX_CHUNK_MS / 1000) * VOICE_SAMPLE_RATE)
      const pauseSamplesThreshold = Math.round((PAUSE_COMMIT_MS / 1000) * VOICE_SAMPLE_RATE)
      const maxTotalSamples = Math.round((MAX_SESSION_DURATION_MS / 1000) * VOICE_SAMPLE_RATE)

      processorNode.onaudioprocess = (event: AudioProcessingEvent) => {
        if (aborted || stopped) return
        const input = event.inputBuffer.getChannelData(0)
        const rms = computeRms(input)
        callbacks.onLevel(Math.min(1, rms * 12))

        const downsampled = downsamplePcm(input, inputSampleRate, VOICE_SAMPLE_RATE)
        if (downsampled.length === 0) return

        bufferedChunks.push(downsampled)
        bufferedSamples += downsampled.length
        totalSamples += downsampled.length

        if (rms >= SPEECH_RMS_THRESHOLD) {
          speechDetectedInChunk = true
          silenceSamples = 0
        } else {
          silenceSamples += downsampled.length
        }

        const shouldFlushOnPause =
          speechDetectedInChunk &&
          bufferedSamples >= minChunkSamples &&
          silenceSamples >= pauseSamplesThreshold
        const shouldFlushOnWindow = bufferedSamples >= maxChunkSamples

        if (shouldFlushOnPause || shouldFlushOnWindow) {
          const wav = flushChunk(minChunkSamples)
          if (wav) callbacks.onChunk(wav)
        }

        if (totalSamples >= maxTotalSamples && !maxDurationFired) {
          maxDurationFired = true
          callbacks.onMaxDuration()
        }
      }

      sourceNode.connect(processorNode)
      processorNode.connect(silentGain)
      silentGain.connect(context.destination)
    },

    stop(): ArrayBuffer | null {
      if (stopped || aborted) return null
      stopped = true
      cleanupAudio()
      const minFinalSamples = Math.round((MIN_FINAL_CHUNK_MS / 1000) * VOICE_SAMPLE_RATE)
      return flushChunk(minFinalSamples)
    },

    abort(): void {
      if (aborted) return
      aborted = true
      stopped = true
      bufferedChunks = []
      bufferedSamples = 0
      cleanupAudio()
    }
  }
}
