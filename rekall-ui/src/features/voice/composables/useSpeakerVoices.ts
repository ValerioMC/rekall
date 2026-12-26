import { computed, onMounted, onUnmounted, readonly, ref, shallowRef, watch, type ComputedRef, type Ref, type WritableComputedRef } from 'vue'
import { nativeSpeech } from '@/features/voice/api/speech.api'
import { useVoiceChoice } from '@/features/voice/composables/useVoiceChoice'
import { reasonOf } from '@/features/voice/lib/failure-reason'
import { readSpeakerId, saveSpeakerId } from '@/features/voice/lib/voice-storage'
import type { SpeakerVoice } from '@/features/voice/model/speech'
import type { VoiceLanguage } from '@/features/voice/model/voice'
import { useDictationStore } from '@/features/voice/store/dictation.store'

interface VoiceList {
  readonly language: VoiceLanguage
  readonly voices: readonly SpeakerVoice[]
}

export interface SpeakerVoices {
  readonly language: ComputedRef<VoiceLanguage>
  readonly voices: ComputedRef<readonly SpeakerVoice[] | null>
  readonly voiceId: WritableComputedRef<string>
  readonly failure: Readonly<Ref<string>>
}

export function useSpeakerVoices(): SpeakerVoices {
  const dictation = useDictationStore()
  const list = shallowRef<VoiceList | null>(null)
  const failure = ref('')
  const language = computed(() => list.value?.language ?? dictation.language)
  const voices = computed(() => list.value?.voices ?? null)
  const voiceId = useVoiceChoice(shownVoiceId, (id) => saveSpeakerId(language.value, id))

  function shownVoiceId(): string {
    const saved = readSpeakerId(language.value)
    const shown = voices.value?.find(({ id }) => id === saved) ?? voices.value?.[0]
    return shown?.id ?? ''
  }

  async function read(): Promise<void> {
    const speech = nativeSpeech()
    if (!speech) return
    const asked = dictation.language
    try {
      show({ language: asked, voices: await speech.speechVoices(asked) })
    } catch (cause) {
      if (asked === dictation.language) failure.value = reasonOf(cause)
    }
  }

  function show(found: VoiceList): void {
    if (found.language !== dictation.language) return
    list.value = found
    failure.value = ''
  }

  watch(() => dictation.language, read, { immediate: true })
  onMounted(() => window.addEventListener('focus', read))
  onUnmounted(() => window.removeEventListener('focus', read))

  return { language, voices, voiceId, failure: readonly(failure) }
}
