import { computed, toValue, type ComputedRef, type MaybeRefOrGetter } from 'vue'
import { useChatEvents } from '@/features/chat/composables/useChatEvents'
import { chatStatus, type ChatStatus } from '@/features/chat/lib/chat-status'
import { useChatStore } from '@/features/chat/store/chat.store'
import type { Terminal } from '@/features/claude/model/terminal'

/**
 * What a chat session says while the peek shows it. The console follows one chat's events, the
 * selected task's; any other chat is heard here for as long as the peek is open. A session the console
 * already follows is read from that stream, never a second one.
 */
export function usePeekedChat(session: MaybeRefOrGetter<Terminal | null>): ComputedRef<ChatStatus> {
  const chat = useChatStore()
  const chatSession = computed(() => {
    const peeked = toValue(session)
    return peeked?.kind === 'CHAT' ? peeked : null
  })
  const heardHere = computed(() => {
    const peeked = chatSession.value
    return peeked !== null && peeked.id !== chat.activeChatId ? peeked.id : null
  })
  const stream = useChatEvents(heardHere)

  return computed(() => {
    const peeked = chatSession.value
    if (peeked === null) return 'ended'
    const followed = heardHere.value === null
    return chatStatus({
      timeline: chat.timelineOf(peeked.id),
      session: peeked,
      connected: followed ? chat.connection.connected : stream.connected.value,
      reconnecting: followed ? chat.connection.reconnecting : stream.reconnecting.value
    })
  })
}
