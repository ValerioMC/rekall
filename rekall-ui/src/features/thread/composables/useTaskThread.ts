import { computed, toValue, watch, type ComputedRef, type MaybeRefOrGetter } from 'vue'
import { useChatStore } from '@/features/chat/store/chat.store'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import { NO_DECISIONS } from '@/features/decisions/model/decision'
import { useDeviationsStore } from '@/features/deviations/store/deviations.store'
import { useWrapupVersionsStore } from '@/features/wrapup/store/wrapup-versions.store'
import type { TaskId } from '@/model/branded'
import { useConsoleStore } from '@/stores/console.store'
import { buildThread } from '../lib/build-thread'
import type { ThreadEntry } from '../model/thread-entry'

/** The thread of a task: its records are read when it is first shown, and the list follows them as they change. */
export function useTaskThread(taskId: MaybeRefOrGetter<TaskId | null>): ComputedRef<readonly ThreadEntry[]> {
  const store = useConsoleStore()
  const deviations = useDeviationsStore()
  const wrapupVersions = useWrapupVersionsStore()
  const terminals = useTerminalStore()
  const chat = useChatStore()
  const wrapupStamp = computed(() => store.wrapups.find((wrapup) => wrapup.taskId === toValue(taskId))?.updatedAt ?? null)

  watch(
    () => toValue(taskId),
    (id) => {
      if (id === null) return
      if (!(id in store.decisionsByTask)) void store.loadDecisions(id).catch(() => undefined)
      if (!deviations.isKnown(id)) void deviations.load(id).catch(() => undefined)
    },
    { immediate: true }
  )

  watch(
    [() => toValue(taskId), wrapupStamp],
    ([id]) => {
      if (id !== null) void wrapupVersions.load(id).catch(() => undefined)
    },
    { immediate: true }
  )

  return computed(() => {
    const id = toValue(taskId)
    if (id === null) return []
    const followed = chat.sessionFor(id)
    return buildThread({
      steps: store.steps.filter((step) => step.taskId === id),
      commits: store.commitReferences.filter((reference) => reference.taskId === id),
      decisions: (store.decisionsByTask[id] ?? NO_DECISIONS).decisions,
      deviations: deviations.of(id),
      wrapup: wrapupVersions.versionsOf(id),
      sessions: terminals.terminals.filter((terminal) => terminal.taskId === id),
      chatTimeline: followed ? chat.timelineOf(followed.id) : null,
      chatSessionId: followed?.id ?? null
    })
  })
}
