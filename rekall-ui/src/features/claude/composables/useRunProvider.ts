import { computed, type ComputedRef } from 'vue'
import { preferredProvider } from '@/common/config/session-launch'
import { useNextSessionProvider } from '@/features/claude/composables/useNextSessionProvider'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import type { SessionProvider } from '@/features/claude/model/session-provider'
import type { TaskId } from '@/model/branded'

/** The live session's provider, else the one the plan gives the next session, else the top bar's. */
export function useRunProvider(taskId: () => TaskId | null): ComputedRef<SessionProvider> {
  const terminals = useTerminalStore()
  const planned = useNextSessionProvider(taskId)
  return computed(() => terminals.terminalForTask(taskId())?.provider ?? planned.value ?? preferredProvider())
}
