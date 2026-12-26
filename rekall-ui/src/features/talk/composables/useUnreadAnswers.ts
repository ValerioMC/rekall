import { computed, ref, watch, type ComputedRef } from 'vue'

export function useUnreadAnswers(
  answeredTurns: () => readonly (readonly string[])[],
  heardAnswers: () => ReadonlySet<string>,
  isFolded: () => boolean
): ComputedRef<number> {
  const seen = ref(answeredTurns().length)

  watch([() => answeredTurns().length, isFolded], ([count, folded]) => {
    if (!folded || count < seen.value) seen.value = count
  })

  return computed(() => {
    if (!isFolded()) return 0
    const heard = heardAnswers()
    return answeredTurns()
      .slice(seen.value)
      .filter((answers) => !answers.every((key) => heard.has(key))).length
  })
}
