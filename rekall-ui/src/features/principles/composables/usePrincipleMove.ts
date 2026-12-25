import { computed, ref } from 'vue'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { moveImpact } from '@/features/principles/lib/move-impact'
import type { LibraryPrinciple, PrincipleSet } from '@/features/principles/model/principles'
import { usePrincipleLibraryStore } from '@/features/principles/store/principleLibrary.store'
import type { PrincipleId, PrincipleSetId, PrincipleTopicId } from '@/model/branded'

interface PendingMove {
  readonly principle: LibraryPrinciple
  readonly from: PrincipleSet
  readonly to: PrincipleSet
  readonly topicId: PrincipleTopicId
}

/** A topic move is saved at once; a move to another language or framework waits for its impact to be accepted. */
export function usePrincipleMove(onMoved: (setId: PrincipleSetId, principleId: PrincipleId) => void) {
  const store = usePrincipleLibraryStore()
  const { run, isRunning } = useAsyncAction()
  const pending = ref<PendingMove | null>(null)

  const impact = computed(() => {
    const move = pending.value
    return move ? moveImpact(move.principle, move.from, move.to) : []
  })

  async function apply(
    from: PrincipleSet,
    principleId: PrincipleId,
    change: { setId?: PrincipleSetId; topicId?: PrincipleTopicId },
    notice: string
  ): Promise<void> {
    const moved = await run(() => store.savePrinciple(from.id, principleId, change), notice)
    if (moved) onMoved(change.setId ?? from.id, principleId)
  }

  function request(
    principle: LibraryPrinciple,
    from: PrincipleSet,
    target: { setId?: PrincipleSetId; topicId?: PrincipleTopicId }
  ): void {
    const to = target.setId && target.setId !== from.id ? store.setById(target.setId) : null
    if (to) {
      pending.value = { principle, from, to, topicId: target.topicId ?? principle.topicId }
      return
    }
    if (!target.topicId || target.topicId === principle.topicId) return
    const topic = store.topics.find((candidate) => candidate.id === target.topicId)
    void apply(from, principle.id, { topicId: target.topicId }, `Moved to ${topic?.name ?? 'the topic'}.`)
  }

  async function accept(): Promise<void> {
    const move = pending.value
    pending.value = null
    if (!move) return
    const topic = move.topicId !== move.principle.topicId ? { topicId: move.topicId } : {}
    await apply(move.from, move.principle.id, { setId: move.to.id, ...topic }, `Moved to ${move.to.name}.`)
  }

  function cancel(): void {
    pending.value = null
  }

  return { pending, impact, moving: isRunning, request, accept, cancel }
}
