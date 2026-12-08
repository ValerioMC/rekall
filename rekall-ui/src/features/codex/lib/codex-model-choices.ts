import type { SelectOption } from '@/components/ui/AppSelect.vue'
import { codexEffortLabel, type CodexModel } from '@/features/codex/model/codex'

/** The levels `model` lists. A saved level stays selectable only while the model is not in the list. */
export function codexEffortOptions(models: readonly CodexModel[], model: string, saved: string): readonly SelectOption[] {
  const selected = models.find((item) => item.model === model)
  const offered =
    selected?.supportedReasoningEfforts.map(({ reasoningEffort }) => ({
      value: reasoningEffort,
      label: codexEffortLabel(reasoningEffort)
    })) ?? []
  if (saved !== 'default' && !selected && !offered.some((item) => item.value === saved)) {
    offered.push({ value: saved, label: saved })
  }
  return [{ value: 'default', label: 'Account default' }, ...offered]
}

/** False for a model the list does not have, so choosing one resets its effort to the default. */
export function codexModelTakesEffort(models: readonly CodexModel[], model: string, effort: string): boolean {
  const selected = models.find((item) => item.model === model)
  return selected?.supportedReasoningEfforts.some((item) => item.reasoningEffort === effort) ?? false
}
