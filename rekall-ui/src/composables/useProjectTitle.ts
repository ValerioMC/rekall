import { computed, type ComputedRef } from 'vue'
import type { ProjectId } from '@/model/branded'
import { useConsoleStore } from '@/stores/console.store'

export function useProjectTitle(projectId: () => ProjectId | null): ComputedRef<string | null> {
  const store = useConsoleStore()

  return computed(() => store.projects.find((project) => project.id === projectId())?.title ?? null)
}
