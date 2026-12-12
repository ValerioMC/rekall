import { computed, toValue, type ComputedRef, type MaybeRefOrGetter, type Ref } from 'vue'
import { storeToRefs } from 'pinia'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import { useNow } from '@/composables/useNow'
import type { TaskId } from '@/model/branded'
import { useConsoleStore } from '@/stores/console.store'
import { statusesOf, type TaskStatus } from '../lib/status-of-task'

export interface Statuses {
  readonly statuses: ComputedRef<TaskStatus[]>
  readonly now: Ref<number>
}

/** Every piece of live work as the dock reads it, the one that needs the person first; the work whose full thread is on screen steps aside. */
export function useStatuses(shownKey: MaybeRefOrGetter<string | null>): Statuses {
  const store = useConsoleStore()
  const { terminals } = storeToRefs(useTerminalStore())
  const now = useNow(15_000)
  const claimedTaskIds = computed(() => new Set<TaskId>(store.reviewQueue.map((item) => item.taskId)))
  const statuses = computed(() =>
    statusesOf({
      sessions: terminals.value,
      tasks: store.tasks,
      steps: store.steps,
      claimedTaskIds: claimedTaskIds.value,
      shownKey: toValue(shownKey),
      now: now.value
    })
  )
  return { statuses, now }
}
