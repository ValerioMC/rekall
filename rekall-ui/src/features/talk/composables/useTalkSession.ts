import { computed, shallowRef, watch, type Ref } from 'vue'
import { useChatStore } from '@/features/chat/store/chat.store'
import type { Terminal } from '@/features/claude/model/terminal'
import { isTalkSession } from '@/features/talk/lib/talk-subject'
import type { TalkSubject } from '@/features/talk/model/talk'
import { useTalkStore } from '@/features/talk/store/talk.store'

/** The chat of the open talk. Once it ends it stays, no longer live, because the session list forgets ended sessions. */
export function useTalkSession(): Readonly<Ref<Terminal | null>> {
  const talk = useTalkStore()
  const chat = useChatStore()
  const session = shallowRef<Terminal | null>(null)
  const live = computed(() => (talk.subject ? liveChatOf(talk.subject) : null))

  function liveChatOf(subject: TalkSubject): Terminal | null {
    return subject.kind === 'task' ? chat.chatForTask(subject.taskId) : chat.knowledgeChatOf(subject.projectId)
  }

  watch(
    [() => talk.subject, live],
    ([subject, found]) => {
      const last = subject && session.value && isTalkSession(session.value, subject) ? session.value : null
      session.value = found ?? (last && { ...last, live: false })
    },
    { immediate: true, flush: 'sync' }
  )

  return session
}
