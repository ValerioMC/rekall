import { computed, ref, watch } from 'vue'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { useKnowledgeChangesStore } from '@/features/knowledge/store/changes.store'
import type { ProjectId } from '@/model/branded'

export function useKnowledgeChangeList(projectId: () => ProjectId) {
  const store = useKnowledgeChangesStore()
  const { run } = useAsyncAction()
  const failedProject = ref<ProjectId | null>(null)
  const changes = computed(() => store.changesOf(projectId()))
  const loadFailed = computed(() => changes.value === null && failedProject.value === projectId())

  async function load(): Promise<void> {
    const id = projectId()
    failedProject.value = null
    const loaded = await run(() => store.load(id).then(() => true))
    if (projectId() === id && !loaded) failedProject.value = id
  }

  watch(projectId, load, { immediate: true })

  return { changes, loadFailed, load }
}
