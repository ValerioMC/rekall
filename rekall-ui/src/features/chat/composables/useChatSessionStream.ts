import { onScopeDispose } from 'vue'
import { subscribeToFrame } from '@/common/stream/consoleEventStream'
import { ChatSessionStreamEventSchema } from '@/features/chat/api/schemas/chat-session-stream.schema'
import { useTerminalStore } from '@/features/claude/store/terminal.store'

/** The `chat-session` frames: what every chat session is doing, followed or not, merged into the session list. */
export function useChatSessionStream(): void {
  const terminals = useTerminalStore()
  const unsubscribe = subscribeToFrame('chat-session', (event) => {
    let payload: unknown
    try {
      payload = JSON.parse((event as MessageEvent<string>).data)
    } catch {
      return
    }
    const parsed = ChatSessionStreamEventSchema.safeParse(payload)
    if (!parsed.success) return
    const session = terminals.terminals.find((terminal) => terminal.id === parsed.data.terminalId)
    if (!session) return
    terminals.upsert({ ...session, chatState: parsed.data.state, awaitingPermission: parsed.data.awaitingPermission })
  })
  onScopeDispose(unsubscribe)
}
