import { onBeforeUnmount, readonly, ref, watch, type Ref } from 'vue'
import { nativeSpeech } from '@/features/voice/api/speech.api'
import { reasonOf } from '@/features/voice/lib/failure-reason'
import type { SpeechEvent, Utterance } from '@/features/voice/model/speech'
import type { VoiceLanguage } from '@/features/voice/model/voice'
import { useDictationStore } from '@/features/voice/store/dictation.store'

const SAMPLE: Readonly<Record<VoiceLanguage, string>> = {
  'it-IT': "Lo sconto si toglie prima, e l'IVA si aggiunge a quello che resta.",
  'en-US': 'The discount comes off first, and VAT is added to what is left.'
}

export interface VoiceSample {
  readonly isPlaying: Readonly<Ref<boolean>>
  readonly failure: Readonly<Ref<string>>
  play(voice: Omit<Utterance, 'text'>): Promise<void>
  stop(): void
}

export function useVoiceSample(): VoiceSample {
  const dictation = useDictationStore()
  const isPlaying = ref(false)
  const failure = ref('')
  let latestRun = 0

  function end(run: number, problem = ''): void {
    if (run !== latestRun) return
    isPlaying.value = false
    failure.value = problem
  }

  function receive(run: number, event: SpeechEvent): void {
    if (event.kind === 'started') return
    end(run, event.kind === 'failed' ? event.text : '')
  }

  async function play(voice: Omit<Utterance, 'text'>): Promise<void> {
    const speech = nativeSpeech()
    if (!speech) return
    const run = ++latestRun
    isPlaying.value = true
    failure.value = ''
    try {
      await speech.speak({ ...voice, text: SAMPLE[voice.language] }, (event) => receive(run, event))
    } catch (cause) {
      end(run, reasonOf(cause))
    }
  }

  function stop(): void {
    failure.value = ''
    if (!isPlaying.value) return
    latestRun += 1
    isPlaying.value = false
    void silence()
  }

  async function silence(): Promise<void> {
    try {
      await nativeSpeech()?.silence()
    } catch (cause) {
      failure.value = reasonOf(cause)
    }
  }

  function restMicrophoneWhilePlaying(): void {
    watch(
      () => isPlaying.value && dictation.isOn,
      (rests) => void dictation.rest(rests),
      { flush: 'sync' }
    )
  }

  restMicrophoneWhilePlaying()
  onBeforeUnmount(stop)

  return { isPlaying: readonly(isPlaying), failure: readonly(failure), play, stop }
}
