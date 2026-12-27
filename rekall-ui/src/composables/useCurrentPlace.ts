import { computed, type ComputedRef } from 'vue'
import { useRoute, type RouteLocationNormalizedLoaded } from 'vue-router'
import { namePlace } from '@/common/shell/history-place'
import { shownRecordOf } from '@/common/shell/shown-record'
import { usePlaceCatalog } from '@/composables/usePlaceCatalog'
import type { TalkPlace } from '@/features/talk/model/talk'
import { useConsoleStore } from '@/stores/console.store'

/** The screen the person is on, named as the history names it, with the anchor of the task or project it shows. */
export function useCurrentPlace(): ComputedRef<TalkPlace> {
  const route = useRoute()
  const store = useConsoleStore()
  const catalog = usePlaceCatalog()

  function anchorAt(route: RouteLocationNormalizedLoaded): string | null {
    const shown = shownRecordOf(route)
    if (!shown) return null
    const records = shown.kind === 'task' ? store.tasks : store.projects
    return records.find((record) => record.id === shown.id)?.anchor ?? null
  }

  return computed(() => {
    const { title, context } = namePlace(route, catalog(), null)
    return { title, context, anchor: anchorAt(route), address: route.fullPath }
  })
}
