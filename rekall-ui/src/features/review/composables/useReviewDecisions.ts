import { ref, shallowRef } from 'vue'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { useSendBackGuardStore } from '@/features/review/store/sendBackGuard.store'
import { useConsoleStore } from '@/stores/console.store'
import type { ReviewItem } from '@/features/catalog/model/review'
import type { ClaimDecision } from '@/features/review/model/claim-decision'

export type ReviewDecisionKind = 'accept' | 'send-back'

interface LastDecision {
  item: ReviewItem
  kind: ReviewDecisionKind
  undo: Extract<ClaimDecision, { action: 'undo' }>
}

interface ReviewDecisionCallbacks {
  onConfirmed: (kind: ReviewDecisionKind, item: ReviewItem) => void
  onUndone: (item: ReviewItem) => void
}

export function useReviewDecisions(callbacks: ReviewDecisionCallbacks) {
  const store = useConsoleStore()
  const sendBackGuard = useSendBackGuardStore()
  const { run } = useAsyncAction()
  const pending = shallowRef<{ key: string; kind: ReviewDecisionKind } | null>(null)
  const last = shallowRef<LastDecision | null>(null)
  const undoing = ref(false)

  function write(item: ReviewItem, decision: ClaimDecision) {
    return item.stepId ? store.decideStepClaim(item.stepId, decision) : store.decideTaskClaim(item.taskId, decision)
  }

  async function apply(item: ReviewItem, kind: ReviewDecisionKind, feedback: string): Promise<boolean> {
    if (pending.value || undoing.value) return false
    const step = item.stepId ? store.steps.find((candidate) => candidate.id === item.stepId) : null
    const record = item.stepId ? step : store.tasks.find((candidate) => candidate.id === item.taskId)
    if (!record || record.claimedAt !== item.claimedAt) return false
    const revision = record.updatedAt
    pending.value = { key: item.key, kind }
    try {
      const decision = kind === 'accept' ? { action: 'accept', revision } as const : { action: 'sendBack', revision, feedback } as const
      const saved = await run(() => write(item, decision))
      if (saved === null) return false
      last.value = {
        item,
        kind,
        undo: {
          action: 'undo',
          outcome: kind === 'accept' ? 'accepted' : 'sentBack',
          revision: saved,
          claimedAt: record.claimedAt,
          runningAt: step?.runningAt ?? null
        }
      }
      callbacks.onConfirmed(kind, item)
      if (kind === 'accept') void run(() => store.rereadTimerStoppedByAccept(item.taskId))
      return true
    } finally {
      pending.value = null
    }
  }

  function sendBack(item: ReviewItem): void {
    if (pending.value || undoing.value || sendBackGuard.pending) return
    sendBackGuard.ask(
      `“${item.stepTitle ?? item.taskTitle}”`,
      (feedback) => apply(item, 'send-back', feedback),
      item.taskTitle
    )
  }

  async function undoLast(): Promise<void> {
    const decision = last.value
    if (!decision || pending.value || undoing.value || sendBackGuard.pending) return
    undoing.value = true
    try {
      const restored = await run(() => write(decision.item, decision.undo))
      if (restored === null) return
      last.value = null
      callbacks.onUndone(decision.item)
    } finally {
      undoing.value = false
    }
  }

  function pendingOf(key: string): ReviewDecisionKind | null {
    return pending.value?.key === key ? pending.value.kind : null
  }

  return { accept: (item: ReviewItem) => apply(item, 'accept', ''), sendBack, last, pending, pendingOf, undoing, undoLast }
}
