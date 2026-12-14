import { ref, type Ref } from 'vue'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { launchChoices } from '@/common/config/session-launch'
import { NOTHING_TO_RUN_MESSAGE, nothingToRun } from '@/model/nothing-to-run'
import { useChatStore } from '@/features/chat/store/chat.store'
import { useOpenSessionInPane } from '@/features/claude/composables/useOpenSessionInPane'
import type { Terminal } from '@/features/claude/model/terminal'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import { useReleaseOnRun } from '@/features/graph/composables/useReleaseOnRun'
import { useConsoleStore } from '@/stores/console.store'
import { useToastStore } from '@/stores/toast.store'

/**
 * Runs the whole task, with no step named, in the session that planned it. The provider and kind
 * are the live session's own, or the server refuses a second session on the task.
 */
export function useStartSteps(): { starting: Ref<boolean>; startSteps: (session: Terminal) => Promise<void> } {
  const store = useConsoleStore()
  const terminals = useTerminalStore()
  const chat = useChatStore()
  const toast = useToastStore()
  const openInPane = useOpenSessionInPane()
  const { releaseBeforeRun } = useReleaseOnRun()
  const { run } = useAsyncAction()
  const starting = ref(false)

  async function startSteps(session: Terminal): Promise<void> {
    const taskId = session.taskId
    if (!taskId || starting.value) return
    starting.value = true
    try {
      await releaseBeforeRun(taskId)
      const task = store.tasks.find((candidate) => candidate.id === taskId) ?? null
      if (nothingToRun(task, store.steps)) {
        toast.notifyError(new Error(NOTHING_TO_RUN_MESSAGE))
        return
      }
      const opened = await run(() => terminals.openForTask(taskId, { ...launchChoices(session.provider), kind: session.kind }))
      if (opened?.kind !== 'CHAT') return
      openInPane(opened)
      chat.beginExecution(opened.id)
    } finally {
      starting.value = false
    }
  }

  return { starting, startSteps }
}
