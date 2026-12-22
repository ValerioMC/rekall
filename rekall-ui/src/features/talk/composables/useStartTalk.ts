import { computed, type ComputedRef, type Ref } from 'vue'
import { launchChoices } from '@/common/config/session-launch'
import { useAsyncAction } from '@/composables/useAsyncAction'
import type { Task } from '@/features/catalog/model/catalog'
import { useChatStore } from '@/features/chat/store/chat.store'
import { useRunProvider } from '@/features/claude/composables/useRunProvider'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import { useTalkRefusal } from '@/features/talk/composables/useTalkRefusal'
import { useTalkStore } from '@/features/talk/store/talk.store'
import type { TaskId } from '@/model/branded'
import { useToastStore } from '@/stores/toast.store'

export interface StartTalk {
  readonly refusal: ComputedRef<string | null>
  readonly isOpening: Ref<boolean>
  start: (fromKeyboard?: boolean) => Promise<void>
}

/** Opens a talk on a task: in its live discussion when it has one, else in a new chat whatever kind of session the person prefers. */
export function useStartTalk(task: () => Task | null): StartTalk {
  const talk = useTalkStore()
  const chat = useChatStore()
  const terminals = useTerminalStore()
  const toast = useToastStore()
  const refusal = useTalkRefusal(task)
  const taskId = computed(() => task()?.id ?? null)
  const provider = useRunProvider(() => taskId.value)
  const { run, isRunning: isOpening } = useAsyncAction()

  async function start(fromKeyboard = false): Promise<void> {
    const id = taskId.value
    if (!id || refusal.value || isOpening.value) return
    if (chat.chatForTask(id)?.mode === 'DISCUSS') talk.open(id, fromKeyboard)
    else await openDiscussion(id, fromKeyboard)
  }

  async function openDiscussion(id: TaskId, fromKeyboard: boolean): Promise<void> {
    const opened = await run(() => terminals.planForTask(id, { ...launchChoices(provider.value), kind: 'CHAT' }, 'DISCUSS'))
    if (opened?.kind === 'CHAT') talk.open(id, fromKeyboard)
    if (opened?.kind !== 'TERMINAL') return
    terminals.float(opened.id)
    toast.notify('Talk needs a chat, and this session opened in a terminal. Discuss the task there.')
  }

  return { refusal, isOpening, start }
}
