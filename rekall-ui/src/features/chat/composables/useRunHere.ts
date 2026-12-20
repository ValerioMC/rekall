import { computed } from 'vue'
import { storeToRefs } from 'pinia'
import { launchChoices } from '@/common/config/session-launch'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { useStartTaskOnRun } from '@/features/catalog/composables/useStartTaskOnRun'
import { useWorkProvider } from '@/features/claude/composables/useWorkProvider'
import { useChatStore } from '@/features/chat/store/chat.store'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import type { Terminal } from '@/features/claude/model/terminal'
import { useConsoleStore } from '@/stores/console.store'

/** Starting a chat on the selected task in its project's folder, with the provider the plan or the header gives. */
export function useRunHere(onOpened: (session: Terminal) => void) {
  const terminals = useTerminalStore()
  const chat = useChatStore()
  const { selectedTask } = storeToRefs(useConsoleStore())
  const { isRunning, run } = useAsyncAction()
  const provider = useWorkProvider(() => selectedTask.value?.id ?? null)
  const { startOnRun } = useStartTaskOnRun()
  const folder = computed(() => selectedTask.value?.projectRepoFolder ?? null)

  async function openHere(): Promise<void> {
    const task = selectedTask.value
    if (!task || !folder.value || isRunning.value) return
    const opened = await run(() => terminals.openForTask(task.id, { ...launchChoices(provider.value), kind: 'CHAT' }), 'Session opened')
    if (!opened) return
    chat.beginExecution(opened.id)
    void startOnRun(task.id)
    onOpened(opened)
  }

  return { selectedTask, provider, folder, isRunning, openHere }
}
