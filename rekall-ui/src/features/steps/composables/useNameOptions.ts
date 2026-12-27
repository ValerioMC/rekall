import { computed, watch, type ComputedRef } from 'vue'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { useProjectPrinciplesStore } from '@/features/principles/store/projectPrinciples.store'
import { nameOptions, type NameOption } from '@/features/steps/lib/step-principles'
import type { ProjectId } from '@/model/branded'

export function useNameOptions(projectId: () => ProjectId): ComputedRef<readonly NameOption[]> {
  const principles = useProjectPrinciplesStore()
  const { run } = useAsyncAction()

  watch(projectId, (id) => void run(() => principles.load(id)), { immediate: true })

  return computed(() => nameOptions(principles.principlesOf(projectId()).groups))
}
