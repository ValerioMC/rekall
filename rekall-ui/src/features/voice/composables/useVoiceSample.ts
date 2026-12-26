import { computed, onBeforeUnmount, type ComputedRef } from 'vue'
import type { Utterance } from '@/features/voice/model/speech'
import type { VoiceLanguage } from '@/features/voice/model/voice'
import { useReaderStore } from '@/features/voice/store/reader.store'

const READER = 'sample'

const SAMPLE: Readonly<Record<VoiceLanguage, string>> = {
  'it-IT': "Lo sconto si toglie prima, e l'IVA si aggiunge a quello che resta.",
  'en-US': 'The discount comes off first, and VAT is added to what is left.'
}

export interface VoiceSample {
  readonly isPlaying: ComputedRef<boolean>
  readonly failure: ComputedRef<string>
  play(voice: Omit<Utterance, 'text'>): void
  stop(): void
}

export function useVoiceSample(): VoiceSample {
  const reader = useReaderStore()

  function play(voice: Omit<Utterance, 'text'>): void {
    void reader.read({ reader: READER, id: voice.language, utterance: { ...voice, text: SAMPLE[voice.language] } })
    reader.finish(READER)
  }

  function stop(): void {
    reader.silence(READER)
  }

  onBeforeUnmount(stop)

  return {
    isPlaying: computed(() => reader.reading?.reader === READER),
    failure: computed(() => (reader.failure?.reader === READER ? reader.failure.text : '')),
    play,
    stop
  }
}
