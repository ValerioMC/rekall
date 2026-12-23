import type { ComputedRef, Ref } from 'vue'
import { launchChoices } from '@/common/config/session-launch'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { useChatStore } from '@/features/chat/store/chat.store'
import { useRunProvider } from '@/features/claude/composables/useRunProvider'
import type { Terminal } from '@/features/claude/model/terminal'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import { useTalkRefusal } from '@/features/talk/composables/useTalkRefusal'
import type { TalkSubject } from '@/features/talk/model/talk'
import { useTalkStore } from '@/features/talk/store/talk.store'
import { useToastStore } from '@/stores/toast.store'

export interface StartTalk {
  readonly refusal: ComputedRef<string | null>
  readonly isOpening: Ref<boolean>
  start: (fromKeyboard?: boolean) => Promise<void>
}

const OPENED_IN_TERMINAL: Readonly<Record<TalkSubject['kind'], string>> = {
  task: 'Talk needs a chat, and this session opened in a terminal. Discuss the task there.',
  knowledge: 'Talk needs a chat, and this session opened in a terminal. Discuss the knowledge base there.'
}

/** Opens a talk on a subject: in its live discussion when it has one, else in a new chat whatever kind of session the person prefers. */
export function useStartTalk(subject: () => TalkSubject): StartTalk {
  const talk = useTalkStore()
  const chat = useChatStore()
  const terminals = useTerminalStore()
  const toast = useToastStore()
  const refusal = useTalkRefusal(subject)
  const taskProvider = useRunProvider(() => {
    const asked = subject()
    return asked.kind === 'task' ? asked.taskId : null
  })
  const { run, isRunning: isOpening } = useAsyncAction()

  async function start(fromKeyboard = false): Promise<void> {
    if (refusal.value || isOpening.value) return
    const asked = subject()
    if (hasLiveDiscussion(asked)) talk.open(asked, fromKeyboard)
    else await openDiscussion(asked, fromKeyboard)
  }

  function hasLiveDiscussion(asked: TalkSubject): boolean {
    if (asked.kind === 'task') return chat.chatForTask(asked.taskId)?.mode === 'DISCUSS'
    return chat.knowledgeChatOf(asked.projectId) !== null
  }

  async function openDiscussion(asked: TalkSubject, fromKeyboard: boolean): Promise<void> {
    const opened = await run(() => launch(asked))
    if (opened?.kind === 'CHAT') talk.open(asked, fromKeyboard)
    if (opened?.kind !== 'TERMINAL') return
    terminals.float(opened.id)
    toast.notify(OPENED_IN_TERMINAL[asked.kind])
  }

  function launch(asked: TalkSubject): Promise<Terminal> {
    if (asked.kind === 'task') return terminals.planForTask(asked.taskId, { ...launchChoices(taskProvider.value), kind: 'CHAT' }, 'DISCUSS')
    return terminals.openForProject(asked.projectId, { ...launchChoices(), kind: 'CHAT', mode: 'DISCUSS_KNOWLEDGE' })
  }

  return { refusal, isOpening, start }
}
