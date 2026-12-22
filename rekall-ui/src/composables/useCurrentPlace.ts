import { computed, type ComputedRef } from 'vue'
import { useRoute, type RouteLocationNormalizedLoaded } from 'vue-router'
import { namePlace } from '@/common/shell/history-place'
import { usePlaceCatalog } from '@/composables/usePlaceCatalog'
import type { TalkPlace } from '@/features/talk/model/talk'
import { locationFromQuery } from '@/model/console-location'
import { useConsoleStore } from '@/stores/console.store'

/** The screen the person is on, named as the history names it, with the anchor of the task or project it shows. */
export function useCurrentPlace(): ComputedRef<TalkPlace> {
  const route = useRoute()
  const store = useConsoleStore()
  const catalog = usePlaceCatalog()

  function anchorOfTask(id: unknown): string | null {
    return store.tasks.find((task) => task.id === id)?.anchor ?? null
  }

  function anchorOfProject(id: unknown): string | null {
    return store.projects.find((project) => project.id === id)?.anchor ?? null
  }

  function anchorAt({ name, params, query }: RouteLocationNormalizedLoaded): string | null {
    if (name === 'task') return anchorOfTask(params.id)
    if (name === 'console') return anchorOfTask(locationFromQuery(query)?.taskId)
    if (name === 'project-summary' || name === 'project-detail') return anchorOfProject(params.id)
    return null
  }

  return computed(() => {
    const { title, context } = namePlace(route, catalog(), null)
    return { title, context, anchor: anchorAt(route), address: route.fullPath }
  })
}
