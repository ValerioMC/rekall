import { computed, type ComputedRef } from 'vue'
import { useRoute } from 'vue-router'
import { shownRecordOf } from '@/common/shell/shown-record'
import type { ProjectId } from '@/model/branded'
import { useConsoleStore } from '@/stores/console.store'

export function useProjectInView(): ComputedRef<ProjectId | null> {
  const route = useRoute()
  const store = useConsoleStore()

  return computed(() => {
    const shown = shownRecordOf(route)
    if (!shown) return null
    if (shown.kind === 'project') return shown.id
    return store.tasks.find((task) => task.id === shown.id)?.projectId ?? null
  })
}
