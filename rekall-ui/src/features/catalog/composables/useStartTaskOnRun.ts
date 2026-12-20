import { useConsoleStore } from '@/stores/console.store'
import { useToastStore } from '@/stores/toast.store'
import type { TaskId } from '@/model/branded'

/**
 * Moves a task waiting in To do to In progress once Run here opened its session. Any other status
 * stays as it is. A refusal is told and the session stays open.
 */
export function useStartTaskOnRun() {
  const store = useConsoleStore()
  const toast = useToastStore()

  async function startOnRun(taskId: TaskId): Promise<void> {
    const task = store.tasks.find((candidate) => candidate.id === taskId)
    if (task?.status !== 'TODO') return
    try {
      await store.setTaskStatus(taskId, 'IN_PROGRESS')
    } catch (caught) {
      toast.notifyError(caught)
    }
  }

  return { startOnRun }
}
