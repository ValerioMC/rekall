import { computed, type ComputedRef } from 'vue'
import type { Task } from '@/features/catalog/model/catalog'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import { sessionAtWork } from '@/model/session-at-work'
import { useConsoleStore } from '@/stores/console.store'

/** Why no talk can open on a task now, or null. */
export function useTalkRefusal(task: () => Task | null): ComputedRef<string | null> {
  const store = useConsoleStore()
  const terminals = useTerminalStore()

  return computed(() => {
    const asked = task()
    if (!asked?.projectRepoFolder) return 'Set this project’s folder on its page to talk about this task.'
    if (sessionAtWork(asked, store.steps, terminals.terminals)) return 'A session is working on this task. Talk opens when it stops.'
    if (terminals.liveTerminalForTask(asked.id)) return 'A terminal session is open on this task. Close it to talk.'
    return null
  })
}
