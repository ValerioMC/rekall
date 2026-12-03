import { reactive, ref, watch } from 'vue'
import { useConsoleStore } from '@/stores/console.store'
import { usePreferencesStore } from '@/features/settings/store/preferences.store'
import { useSendBackGuardStore } from '@/features/review/store/sendBackGuard.store'
import { useTaskPlan } from '@/features/steps/composables/useTaskPlan'
import { useTaskReviewActions } from '@/features/task/composables/useTaskReviewActions'
import type { ReviewItem } from '@/features/catalog/model/review'

export type ReviewDecisionKind = 'accept' | 'send-back'

export interface ReviewDecisions {
  accept: (item: ReviewItem) => Promise<void>
  sendBack: (item: ReviewItem) => Promise<void>
  pendingOf: (key: string) => ReviewDecisionKind | null
  consumeOutcome: (key: string) => ReviewDecisionKind | null
}

export interface ReviewDecisionCallbacks {
  onConfirmed?: (kind: ReviewDecisionKind, item: ReviewItem) => void
}

/**
 * Accepting or sending back a queue item: a claimed step through the plan, a task handed in whole
 * through its own actions. Tracks in-flight saves so buttons stay honest and classifies confirmed
 * store removals so the feed distinguishes acceptance from send-back.
 */
export function useReviewDecisions(callbacks: ReviewDecisionCallbacks = {}): ReviewDecisions {
  const store = useConsoleStore()
  const preferences = usePreferencesStore()
  const sendBackGuard = useSendBackGuardStore()
  const plan = useTaskPlan()

  const pending = reactive<Record<string, ReviewDecisionKind>>({})
  const outcomes = new Map<string, ReviewDecisionKind>()
  const guardedItem = ref<ReviewItem | null>(null)

  function stepOf(item: ReviewItem) {
    return store.steps.find((candidate) => candidate.id === item.stepId)
  }

  function taskOf(item: ReviewItem) {
    return store.tasks.find((candidate) => candidate.id === item.taskId)
  }

  function stillWaiting(key: string): boolean {
    return store.reviewQueue.some((candidate) => candidate.key === key)
  }

  watch(
    () => [sendBackGuard.pending !== null, sendBackGuard.confirming] as const,
    ([awaiting, confirming]) => {
      const item = guardedItem.value
      if (!item) return
      if (confirming) {
        pending[item.key] = 'send-back'
        return
      }
      if (awaiting) return
      delete pending[item.key]
      guardedItem.value = null
      if (stillWaiting(item.key)) outcomes.delete(item.key)
      else callbacks.onConfirmed?.('send-back', item)
    }
  )

  async function accept(item: ReviewItem): Promise<void> {
    if (pending[item.key]) return
    const step = stepOf(item)
    const task = taskOf(item)
    if (!step && !task) return
    pending[item.key] = 'accept'
    outcomes.set(item.key, 'accept')
    try {
      if (step) await plan.markForward(step)
      else if (task) await useTaskReviewActions(() => task).accept()
    } finally {
      delete pending[item.key]
      if (stillWaiting(item.key)) outcomes.delete(item.key)
      else callbacks.onConfirmed?.('accept', item)
    }
  }

  async function sendBack(item: ReviewItem): Promise<void> {
    if (pending[item.key]) return
    const step = stepOf(item)
    const task = taskOf(item)
    if (!step && !task) return
    if (preferences.reviewConfirmSendBack) {
      guardedItem.value = item
      outcomes.set(item.key, 'send-back')
      if (step) await plan.sendBack(step)
      else if (task) await useTaskReviewActions(() => task).sendBack()
      return
    }
    pending[item.key] = 'send-back'
    outcomes.set(item.key, 'send-back')
    try {
      if (step) await plan.sendBack(step)
      else if (task) await useTaskReviewActions(() => task).sendBack()
    } finally {
      delete pending[item.key]
      if (stillWaiting(item.key)) outcomes.delete(item.key)
      else callbacks.onConfirmed?.('send-back', item)
    }
  }

  function pendingOf(key: string): ReviewDecisionKind | null {
    return pending[key] ?? null
  }

  function consumeOutcome(key: string): ReviewDecisionKind | null {
    const outcome = outcomes.get(key) ?? null
    outcomes.delete(key)
    return outcome
  }

  return { accept, sendBack, pendingOf, consumeOutcome }
}
