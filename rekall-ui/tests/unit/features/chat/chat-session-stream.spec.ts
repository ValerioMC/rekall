import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { effectScope, type EffectScope } from 'vue'
import { subscribeToFrame, type FrameListener } from '@/common/stream/consoleEventStream'
import { useChatSessionStream } from '@/features/chat/composables/useChatSessionStream'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import type { TaskId, TerminalId } from '@/model/branded'
import { chatSession } from './support'

vi.mock('@/common/stream/consoleEventStream', () => ({ subscribeToFrame: vi.fn(() => () => undefined) }))

const OTHER_TASK = 't-2' as TaskId
const OTHER_CHAT = 'chat-2' as TerminalId

function deliver(listener: FrameListener, payload: unknown): void {
  listener({ data: typeof payload === 'string' ? payload : JSON.stringify(payload) } as MessageEvent<string>)
}

describe('the chat-session frame', () => {
  let scope: EffectScope
  let listener: FrameListener

  beforeEach(() => {
    setActivePinia(createPinia())
    scope = effectScope()
    scope.run(() => useChatSessionStream())
    expect(subscribeToFrame).toHaveBeenLastCalledWith('chat-session', expect.any(Function))
    listener = vi.mocked(subscribeToFrame).mock.calls[0]![1]
  })

  afterEach(() => {
    scope.stop()
    vi.clearAllMocks()
  })

  it('updates the state of a session on a task that is not followed', () => {
    const terminals = useTerminalStore()
    terminals.upsert(chatSession({ id: OTHER_CHAT, taskId: OTHER_TASK }))

    deliver(listener, { terminalId: OTHER_CHAT, taskId: OTHER_TASK, projectId: 'p-1', state: 'waiting', awaitingPermission: true })

    expect(terminals.terminals[0]).toMatchObject({ chatState: 'waiting', awaitingPermission: true })
  })

  it('ignores a malformed frame and a session it does not list', () => {
    const terminals = useTerminalStore()
    terminals.upsert(chatSession({ id: OTHER_CHAT, taskId: OTHER_TASK }))

    deliver(listener, 'not json')
    deliver(listener, { terminalId: OTHER_CHAT, state: 'sleeping' })
    deliver(listener, { terminalId: 'unknown', taskId: null, projectId: 'p-1', state: 'working', awaitingPermission: false })

    expect(terminals.terminals).toHaveLength(1)
    expect(terminals.terminals[0]).toMatchObject({ chatState: null, awaitingPermission: false })
  })
})
