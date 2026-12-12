import { useRouter } from 'vue-router'
import { useChatStore } from '@/features/chat/store/chat.store'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import type { TaskId } from '@/model/branded'
import { useConsoleStore } from '@/stores/console.store'

/** Shows a task's thread full-size, for a task with records but no session to open. */
export function useOpenThread(): (taskId: TaskId) => void {
  const store = useConsoleStore()
  const chat = useChatStore()
  const terminals = useTerminalStore()
  const router = useRouter()

  return (taskId) => {
    store.selectTask(taskId)
    store.openChat()
    chat.select(null)
    terminals.unfloat()
    if (router.currentRoute.value.name !== 'console') void router.push({ name: 'console' })
  }
}
