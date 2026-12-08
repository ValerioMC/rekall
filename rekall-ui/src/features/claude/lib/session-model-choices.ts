import type { SelectOption } from '@/components/ui/AppSelect.vue'

/** A model a provider's CLI lists, as Codex and Antigravity both describe theirs. */
export interface ListedModel {
  readonly model: string
  readonly displayName: string
}

/** The account default, then the listed models. A saved model the list no longer has stays selectable. */
export function listedModelOptions(models: readonly ListedModel[], saved: string): readonly SelectOption[] {
  const offered = models.map((item) => ({ value: item.model, label: item.displayName }))
  if (saved !== 'default' && !offered.some((item) => item.value === saved)) {
    offered.push({ value: saved, label: saved })
  }
  return [{ value: 'default', label: 'Account default' }, ...offered]
}
