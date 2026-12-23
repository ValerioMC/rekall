import { computed, type ComputedRef } from 'vue'
import { useTalkRefusal } from '@/features/talk/composables/useTalkRefusal'
import type { TalkSubject } from '@/features/talk/model/talk'
import { useTalkStore } from '@/features/talk/store/talk.store'

/** Why a subject's key is off, or null. Nothing holds it while its talk is open: it brings the panel back. */
export function useTalkKeyReason(subject: () => TalkSubject): ComputedRef<string | null> {
  const talk = useTalkStore()
  const refusal = useTalkRefusal(subject)
  return computed(() => (talk.isAbout(subject()) ? null : refusal.value))
}
