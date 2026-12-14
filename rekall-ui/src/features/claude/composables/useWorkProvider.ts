import { computed, type ComputedRef } from 'vue'
import { preferredProvider } from '@/common/config/session-launch'
import { useNextSessionProvider } from '@/features/claude/composables/useNextSessionProvider'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import type { SessionProvider } from '@/features/claude/model/session-provider'
import type { TaskId } from '@/model/branded'

/** The provider of the live session that works the task's steps, else the plan's next session, else the top bar's. */
export function useWorkProvider(taskId: () => TaskId | null): ComputedRef<SessionProvider> {
  const terminals = useTerminalStore()
  const planned = useNextSessionProvider(taskId)
  return computed(() => {
    const session = terminals.terminalForTask(taskId())
    const working = session?.live && session.worksSteps ? session.provider : null
    return working ?? planned.value ?? preferredProvider()
  })
}
