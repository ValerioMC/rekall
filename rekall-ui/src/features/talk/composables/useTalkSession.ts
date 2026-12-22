import { computed, shallowRef, watch, type Ref } from 'vue'
import { useChatStore } from '@/features/chat/store/chat.store'
import type { Terminal } from '@/features/claude/model/terminal'
import { useTalkStore } from '@/features/talk/store/talk.store'

/** The chat of the open talk. Once it ends it stays, no longer live, because the session list forgets ended sessions. */
export function useTalkSession(): Readonly<Ref<Terminal | null>> {
  const talk = useTalkStore()
  const chat = useChatStore()
  const session = shallowRef<Terminal | null>(null)
  const live = computed(() => chat.chatForTask(talk.taskId))

  watch(
    [() => talk.taskId, live],
    ([taskId, found]) => {
      const last = session.value?.taskId === taskId ? session.value : null
      session.value = found ?? (last && { ...last, live: false })
    },
    { immediate: true, flush: 'sync' }
  )

  return session
}
