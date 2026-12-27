import { computed, onBeforeUnmount, onMounted, ref, watch, type ComputedRef } from 'vue'
import { useCurrentPlace } from '@/composables/useCurrentPlace'
import type { TalkSubject } from '@/features/talk/model/talk'
import { useTalkStore } from '@/features/talk/store/talk.store'
import { nativeVoice } from '@/features/voice/api/voice.api'
import { useDictationStore } from '@/features/voice/store/dictation.store'
import type { ProjectId } from '@/model/branded'

const DESTINATION = 'Talk'

/** `none` is a console with no native voice: there the person types. */
export type MicrophoneState = 'none' | 'off' | 'starting' | 'downloading' | 'listening' | 'resting' | 'finishing'

export function keepsListening(microphone: MicrophoneState): boolean {
  return microphone === 'listening' || microphone === 'resting'
}

export interface TalkMicrophone {
  readonly state: ComputedRef<MicrophoneState>
  readonly provisional: ComputedRef<string>
  readonly problem: ComputedRef<string | null>
  listen: () => void
  mute: () => void
}

/**
 * Dictation into the draft of `subject`, on from the moment the talk opens until it closes. Another
 * run is stopped first, and listening starts once it has written its last words.
 */
export function useTalkMicrophone(subject: TalkSubject, projectId: () => ProjectId): TalkMicrophone {
  const dictation = useDictationStore()
  const talk = useTalkStore()
  const place = useCurrentPlace()
  const available = nativeVoice() !== null
  const waitsForIdle = ref(false)
  const isOurs = computed(() => dictation.destinationName === DESTINATION)

  const state = computed<MicrophoneState>(() => {
    if (!available) return 'none'
    if (!isOurs.value || dictation.phase === 'idle' || dictation.phase === 'error') return 'off'
    return dictation.phase === 'listening' && dictation.isResting ? 'resting' : dictation.phase
  })

  function begin(): void {
    void dictation.start(projectId(), { name: DESTINATION, write: (words) => talk.hear(place.value, words, subject) })
  }

  function listen(): void {
    if (!available) return
    if (!dictation.isOn) {
      begin()
      return
    }
    if (isOurs.value && dictation.phase !== 'finishing') return
    waitsForIdle.value = true
    void dictation.stop()
  }

  function mute(): void {
    waitsForIdle.value = false
    if (isOurs.value) void dictation.stop()
  }

  watch(
    () => dictation.isOn,
    (isOn) => {
      if (isOn || !waitsForIdle.value) return
      waitsForIdle.value = false
      begin()
    }
  )

  onMounted(listen)
  onBeforeUnmount(mute)

  return {
    state,
    provisional: computed(() => (isOurs.value ? dictation.provisional : '')),
    problem: computed(() => (available && dictation.phase === 'error' ? dictation.failure : null)),
    listen,
    mute
  }
}
