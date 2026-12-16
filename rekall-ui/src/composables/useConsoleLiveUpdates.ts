import { storeToRefs } from 'pinia'
import { useClaimNotifications } from '@/composables/useClaimNotifications'
import { useChatSessionStream } from '@/features/chat/composables/useChatSessionStream'
import { useContextFillStream } from '@/features/context-fill/composables/useContextFillStream'
import { useDeviationsStore } from '@/features/deviations/store/deviations.store'
import { usePreviewStream } from '@/features/preview/composables/usePreviewStream'
import { useQueueSessionSync } from '@/features/queue/composables/useQueueSessionSync'
import { useRunQueueStore } from '@/features/queue/store/runQueue.store'
import { useStepStream } from '@/features/steps/composables/useStepStream'
import { useConsoleStore } from '@/stores/console.store'

/** Keeps the console's rows, the run queue and claim notifications current while a screen with the console header is open. */
export function useConsoleLiveUpdates(): void {
  const store = useConsoleStore()
  const runQueue = useRunQueueStore()
  const deviations = useDeviationsStore()
  const { reviewQueue, isLoading } = storeToRefs(store)

  useStepStream(
    (taskId, steps) => store.applyStepEvent(taskId, steps),
    (review) => store.applyTaskReview(review),
    (event) => store.applyWrapupEvent(event),
    (reference) => store.applyCommitReference(reference),
    (queue) => runQueue.apply(queue),
    () => void store.applyNoteWritten(),
    () => void store.applyTaskCreated(),
    (taskId) => void deviations.load(taskId).catch(() => undefined),
    (taskId) => void store.loadFeedback(taskId).catch(() => undefined),
    (taskId) => void store.loadDecisions(taskId).catch(() => undefined)
  )
  useChatSessionStream()
  usePreviewStream()
  useContextFillStream((event) => store.applyContextFillEvent(event))
  useQueueSessionSync()
  useClaimNotifications(reviewQueue, isLoading)
}
