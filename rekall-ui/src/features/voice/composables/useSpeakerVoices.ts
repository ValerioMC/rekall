import { computed, onMounted, onUnmounted, readonly, ref, shallowRef, watch, type ComputedRef, type Ref, type WritableComputedRef } from 'vue'
import { nativeSpeech } from '@/features/voice/api/speech.api'
import { useVoiceChoice } from '@/features/voice/composables/useVoiceChoice'
import { reasonOf } from '@/features/voice/lib/failure-reason'
import { readSpeakerId, readVoiceLanguage, saveSpeakerId } from '@/features/voice/lib/voice-storage'
import type { SpeakerVoice } from '@/features/voice/model/speech'
import type { VoiceLanguage } from '@/features/voice/model/voice'
import type { ProjectId } from '@/model/branded'

interface VoiceList {
  readonly language: VoiceLanguage
  readonly voices: readonly SpeakerVoice[]
}

export interface SpeakerVoices {
  readonly language: ComputedRef<VoiceLanguage>
  readonly voices: ComputedRef<readonly SpeakerVoice[] | null>
  readonly voiceId: WritableComputedRef<string>
  readonly applicationVoice: ComputedRef<SpeakerVoice | undefined>
  readonly failure: Readonly<Ref<string>>
}

export function useSpeakerVoices(projectId: () => ProjectId | null = () => null): SpeakerVoices {
  const list = shallowRef<VoiceList | null>(null)
  const failure = ref('')
  const spoken = computed(() => readVoiceLanguage(projectId()))
  const language = computed(() => list.value?.language ?? spoken.value)
  const voices = computed(() => list.value?.voices ?? null)
  const applicationVoice = computed(() => installed(readSpeakerId(language.value)) ?? voices.value?.[0])
  const voiceId = useVoiceChoice(shownVoiceId, (id) => saveSpeakerId(language.value, id, projectId()))

  function installed(voiceId: string | null): SpeakerVoice | undefined {
    return voices.value?.find(({ id }) => id === voiceId)
  }

  function shownVoiceId(): string {
    const shown = installed(readSpeakerId(language.value, projectId())) ?? applicationVoice.value
    return shown?.id ?? ''
  }

  async function read(): Promise<void> {
    const speech = nativeSpeech()
    if (!speech) return
    const asked = spoken.value
    try {
      show({ language: asked, voices: await speech.speechVoices(asked) })
    } catch (cause) {
      if (asked === spoken.value) failure.value = reasonOf(cause)
    }
  }

  function show(found: VoiceList): void {
    if (found.language !== spoken.value) return
    list.value = found
    failure.value = ''
  }

  watch(spoken, read, { immediate: true })
  onMounted(() => window.addEventListener('focus', read))
  onUnmounted(() => window.removeEventListener('focus', read))

  return { language, voices, voiceId, applicationVoice, failure: readonly(failure) }
}
