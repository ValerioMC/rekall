import { defineStore } from 'pinia'
import { reactive } from 'vue'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { launchChoices } from '@/common/config/session-launch'
import { NOTHING_TO_RUN_MESSAGE, nothingToRun } from '@/model/nothing-to-run'
import { useChatStore } from '@/features/chat/store/chat.store'
import { useOpenSessionInPane } from '@/features/claude/composables/useOpenSessionInPane'
import type { Terminal } from '@/features/claude/model/terminal'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import { useReleaseOnRun } from '@/features/graph/composables/useReleaseOnRun'
import type { TaskId } from '@/model/branded'
import { useConsoleStore } from '@/stores/console.store'
import { useToastStore } from '@/stores/toast.store'

export const useStartStepsStore = defineStore('startSteps', () => {
  const store = useConsoleStore()
  const terminals = useTerminalStore()
  const chat = useChatStore()
  const toast = useToastStore()
  const openInPane = useOpenSessionInPane()
  const { releaseBeforeRun } = useReleaseOnRun()
  const { run } = useAsyncAction()
  const startingTasks = reactive(new Set<TaskId>())

  async function startSteps(session: Terminal): Promise<void> {
    const taskId = session.taskId
    if (!taskId || session.worksSteps || startingTasks.has(taskId)) return
    startingTasks.add(taskId)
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
      startingTasks.delete(taskId)
    }
  }

  return { startingTasks, startSteps }
})
