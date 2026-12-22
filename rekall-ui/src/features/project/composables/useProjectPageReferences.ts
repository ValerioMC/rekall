import { computed, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { pageTitleKey } from '@/common/markdown/page-reference'
import { knowledgePath } from '@/features/knowledge/lib/knowledge-address'
import { useProjectSectionsStore } from '@/features/project/store/projectSections.store'
import type { ProjectId } from '@/model/branded'

export function useProjectPageReferences(projectId: () => ProjectId | undefined) {
  const store = useProjectSectionsStore()
  const router = useRouter()
  const { run } = useAsyncAction()

  const projectPages = computed(() => {
    const id = projectId()
    return id ? store.referencePagesOf(id) : null
  })

  watch(
    projectId,
    (id) => {
      if (id) void run(() => store.ensureLoaded(id))
    },
    { immediate: true }
  )

  function addressOfPage(title: string): string | null {
    const id = projectId()
    if (!id) return null
    const page = store.sectionsOf(id).find((section) => pageTitleKey(section.title) === pageTitleKey(title))
    return page ? knowledgePath(id, { view: 'page', pageId: page.id, history: false }) : null
  }

  function openProjectPage(title: string): void {
    const address = addressOfPage(title)
    if (address) void router.push(address)
  }

  return { projectPages, addressOfPage, openProjectPage }
}
