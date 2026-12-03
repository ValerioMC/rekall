import { computed, type ComputedRef } from 'vue'
import { useConsoleStore } from '@/stores/console.store'
import type { SessionProvider } from '@/features/claude/model/session-provider'
import { nextSessionProvider } from '@/features/steps/lib/step-sessions'
import type { TaskId } from '@/model/branded'

/** The provider the plan gives the session that works the task next; null when the plan stores none. */
export function useNextSessionProvider(taskId: () => TaskId | null): ComputedRef<SessionProvider | null> {
  const console_ = useConsoleStore()
  return computed(() => {
    const id = taskId()
    if (!id) return null
    const checklist = console_.steps
      .filter((step) => step.taskId === id && step.state !== 'DRAFT')
      .sort((a, b) => a.position - b.position)
    return nextSessionProvider(checklist)
  })
}
