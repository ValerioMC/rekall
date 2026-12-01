import { ref } from 'vue'
import { ApiError } from '@/api/client'
import type { ChangeMove, RunMove } from '@/features/knowledge/api/runs.api'
import { useKnowledgeRunsStore } from '@/features/knowledge/store/runs.store'
import { useToastStore } from '@/stores/toast.store'
import type { RunChange } from '@/features/knowledge/lib/restructure-runs'
import type { KnowledgeRunId, ProjectId } from '@/model/branded'

const CONFLICT = 409

const RUN_DONE: Readonly<Record<RunMove, string>> = {
  apply: 'Restructure applied. Look through the pages, then keep or revert what changed.',
  reject: 'Restructure rejected, nothing changed',
  keep: 'Restructure kept',
  revert: 'Restructure reverted. Each page keeps the text it had in its History.',
  reapply: 'Restructure applied again'
}

const CHANGE_DONE: Readonly<Record<ChangeMove, string>> = {
  keep: 'kept',
  revert: 'reverted. The text it replaced is in the page\'s History',
  reapply: 'applied again'
}

/** A person's moves on a restructure: apply, reject, keep, revert, apply again. A refused move stays on screen with its reason; `applied` runs after one that wrote records. */
export function useRunDecisions(projectId: () => ProjectId, applied: () => void) {
  const runs = useKnowledgeRunsStore()
  const toast = useToastStore()
  const deciding = ref(false)
  const refusal = ref<string | null>(null)

  async function attempt(write: () => Promise<void>, done: string): Promise<boolean> {
    if (deciding.value) return false
    deciding.value = true
    refusal.value = null
    try {
      await write()
      toast.notify(done)
      return true
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === CONFLICT) refusal.value = failure.message
      else toast.notifyError(failure)
      return false
    } finally {
      deciding.value = false
    }
  }

  async function moveRunBy(run: KnowledgeRunId, move: RunMove): Promise<boolean> {
    const done = await attempt(() => runs.moveWhole(projectId(), run, move), RUN_DONE[move])
    if (done && move !== 'reject' && move !== 'keep') applied()
    return done
  }

  async function moveChange(change: RunChange, move: ChangeMove): Promise<boolean> {
    const done = await attempt(() => runs.moveOne(projectId(), change.id, move), `${change.title} ${CHANGE_DONE[move]}`)
    if (done && move !== 'keep') applied()
    return done
  }

  return { deciding, refusal, moveRun: moveRunBy, moveChange }
}
