import { useOpenSessionInPane } from '@/features/claude/composables/useOpenSessionInPane'
import type { Terminal } from '@/features/claude/model/terminal'
import type { TaskId } from '@/model/branded'
import { useOpenThread } from './useOpenThread'

/** Shows a task's whole thread in the chat pane: through its live chat when it has one, else as the records alone. */
export function useOpenFullThread(): (taskId: TaskId, liveChat: Terminal | null) => void {
  const openInPane = useOpenSessionInPane()
  const openThread = useOpenThread()
  return (taskId, liveChat) => {
    if (liveChat) openInPane(liveChat)
    else openThread(taskId)
  }
}
