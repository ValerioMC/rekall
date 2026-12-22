import { computed, ref, watch, type ComputedRef } from 'vue'

/** How many answers arrived since the panel was last open. */
export function useUnreadAnswers(answers: () => number, folded: () => boolean): ComputedRef<number> {
  const read = ref(answers())

  watch([answers, folded], ([count, isFolded]) => {
    if (!isFolded || count < read.value) read.value = count
  })

  return computed(() => (folded() ? Math.max(0, answers() - read.value) : 0))
}
