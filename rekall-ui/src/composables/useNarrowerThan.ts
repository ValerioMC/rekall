import { computed, type ComputedRef, type Ref } from 'vue'
import { useElementWidth } from '@/composables/useElementWidth'
import { usePreferencesStore } from '@/features/settings/store/preferences.store'

const DEFAULT_ROOT_FONT_PIXELS = 16

/** Whether an element is narrower than `rem` at the console's text scale, so a threshold keeps its meaning when the text grows. Never true before the element is mounted. */
export function useNarrowerThan(target: Ref<HTMLElement | null>, rem: number): ComputedRef<boolean> {
  const preferences = usePreferencesStore()
  const width = useElementWidth(target)

  return computed(() => width.value > 0 && width.value < rem * DEFAULT_ROOT_FONT_PIXELS * (preferences.scale / 100))
}
