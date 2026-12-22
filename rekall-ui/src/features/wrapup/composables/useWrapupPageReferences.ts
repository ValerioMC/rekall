import { computed, ref, watch, type ComputedRef } from 'vue'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { useKnowledgeStream } from '@/features/knowledge/composables/useKnowledgeStream'
import { waitingPageAddress, waitingPagesOf } from '@/features/knowledge/lib/waiting-pages'
import { useKnowledgeChangesStore } from '@/features/knowledge/store/changes.store'
import { useProjectPageReferences } from '@/features/project/composables/useProjectPageReferences'
import { useProjectSectionStream } from '@/features/project/composables/useProjectSectionStream'
import { useProjectSectionsStore } from '@/features/project/store/projectSections.store'
import type { ReferencePage } from '@/common/markdown/page-reference'
import type { ProjectId } from '@/model/branded'

export interface WrapupPageReferences {
  /** The project's pages, then the ones that wait for review; `null` until both are known. */
  readonly pages: ComputedRef<readonly ReferencePage[] | null>
  /** Where a title opens: its page, else the proposal that would add it, else nowhere. */
  addressOf(title: string): string | null
}

/** The pages a wrapup can name, kept true while proposals are accepted or rejected elsewhere. */
export function useWrapupPageReferences(projectId: () => ProjectId | undefined): WrapupPageReferences {
  const changes = useKnowledgeChangesStore()
  const sections = useProjectSectionsStore()
  const { projectPages, addressOfPage } = useProjectPageReferences(projectId)
  const { run } = useAsyncAction()
  const askedProject = ref<ProjectId | null>(null)

  const pending = computed(() => {
    const id = projectId()
    return id ? (changes.changesOf(id)?.pending ?? null) : null
  })
  const pages = computed(() => {
    const changesUnknown = pending.value === null && askedProject.value !== projectId()
    if (projectPages.value === null || changesUnknown) return null
    return [...projectPages.value, ...waitingPagesOf(pending.value ?? [])]
  })

  async function loadChanges(id: ProjectId): Promise<void> {
    await run(() => changes.load(id))
    askedProject.value = id
  }

  watch(
    projectId,
    (id) => {
      if (id) void loadChanges(id)
    },
    { immediate: true }
  )
  useKnowledgeStream((id) => void run(() => changes.refresh(id)))
  useProjectSectionStream(({ projectId: id }) => void run(() => sections.applyEvent(id)))

  function addressOf(title: string): string | null {
    return addressOfPage(title) ?? waitingPageAddress(pending.value ?? [], title)
  }

  return { pages, addressOf }
}
