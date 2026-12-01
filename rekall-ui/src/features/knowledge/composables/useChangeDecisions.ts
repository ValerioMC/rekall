import { ref } from 'vue'
import { ApiError } from '@/api/client'
import { verbOf } from '@/features/knowledge/lib/change-words'
import { useKnowledgeChangesStore } from '@/features/knowledge/store/changes.store'
import { useToastStore } from '@/stores/toast.store'
import type { KnowledgeChange, SettledChange } from '@/features/knowledge/model/change'
import type { KnowledgeChangeId, ProjectId } from '@/model/branded'

/** A decision the knowledge base refused, and the change to look at because of it. */
export interface Refusal {
  readonly text: string
  readonly changeId: KnowledgeChangeId | null
}

const CONFLICT = 409

/** A person's decisions on a project's waiting changes. A refused one stays on screen with its reason; `applied` runs after a write. */
export function useChangeDecisions(projectId: () => ProjectId, applied: () => void) {
  const store = useKnowledgeChangesStore()
  const toast = useToastStore()
  const deciding = ref(false)
  const refusal = ref<Refusal | null>(null)

  async function attempt(write: () => Promise<void>, done: string, shownOnRefusal: () => KnowledgeChangeId | null): Promise<boolean> {
    if (deciding.value) return false
    deciding.value = true
    refusal.value = null
    try {
      await write()
      toast.notify(done)
      return true
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === CONFLICT) refusal.value = { text: failure.message, changeId: shownOnRefusal() }
      else toast.notifyError(failure)
      return false
    } finally {
      deciding.value = false
    }
  }

  async function accept(change: KnowledgeChange): Promise<void> {
    const done = `${verbOf(change)} ${change.title}: applied`
    if (await attempt(() => store.decide(change, 'accept'), done, () => change.id)) applied()
  }

  async function reject(change: KnowledgeChange): Promise<void> {
    const done = `${verbOf(change)} ${change.title}: rejected, nothing changed`
    await attempt(() => store.decide(change, 'reject'), done, () => change.id)
  }

  async function acceptAll(count: number): Promise<void> {
    const done = `${count} ${count === 1 ? 'change' : 'changes'} applied`
    if (await attempt(() => store.decideAll(projectId(), 'accept'), done, firstStuck)) applied()
  }

  async function rejectAll(count: number): Promise<void> {
    const done = `${count} ${count === 1 ? 'change' : 'changes'} rejected, nothing changed`
    await attempt(() => store.decideAll(projectId(), 'reject'), done, () => null)
  }

  async function restore(change: SettledChange): Promise<void> {
    const versionId = change.restorableVersionId
    if (!versionId) return
    const done = `${change.title} restored`
    if (await attempt(() => store.restore(projectId(), versionId), done, () => null)) applied()
  }

  function firstStuck(): KnowledgeChangeId | null {
    const pending = store.changesOf(projectId())?.pending ?? []
    return pending.find((change) => change.stale || change.blocker?.kind === 'PAGE_REJECTED')?.id ?? null
  }

  return { deciding, refusal, accept, reject, acceptAll, rejectAll, restore }
}
