import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'
import { answerPermission, interrupt, sendMessage } from '@/features/chat/api/chat.api'
import { emptyTimeline, foldEvent, startTurn } from '@/features/chat/lib/timeline'
import { awaitRenewedSession } from '@/features/claude/lib/renewed-session'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import { trackSave } from '@/stores/console/rows'
import type { ChatEvent } from '@/features/chat/model/chat-event'
import type { Timeline } from '@/features/chat/model/timeline'
import type { Terminal } from '@/features/claude/model/terminal'
import type { ProjectId, TaskId, TerminalId } from '@/model/branded'

export interface ChatConnection {
  readonly connected: boolean
  readonly reconnecting: boolean
}

/**
 * Chat sessions: each one's timeline folded from its event stream, the followed one and its
 * connection, and the writes to it. The session records stay in the terminal store, which lists both kinds.
 */
export const useChatStore = defineStore('chat', () => {
  const terminals = useTerminalStore()
  const timelines = shallowRef<Readonly<Record<string, Timeline>>>({})
  const activeChatId = ref<TerminalId | null>(null)
  const connection = ref<ChatConnection>({ connected: false, reconnecting: false })
  const followingIds = ref<readonly TerminalId[]>([])
  const replayedIds = ref<readonly TerminalId[]>([])
  const executionChatId = ref<TerminalId | null>(null)
  const sendState = ref('saved')
  const answerState = ref('saved')
  const stopState = ref('saved')

  const activeSession = computed(
    () => terminals.terminals.find((terminal) => terminal.id === activeChatId.value) ?? null
  )
  const activeTimeline = computed(() =>
    activeChatId.value ? timelineOf(activeChatId.value) : emptyTimeline()
  )
  const liveChats = computed(() =>
    terminals.terminals.filter((terminal) => terminal.kind === 'CHAT' && terminal.live)
  )
  const sending = computed(() => sendState.value === 'saving')
  const answering = computed(() => answerState.value === 'saving')
  const stopping = computed(() => stopState.value === 'saving')

  function timelineOf(id: TerminalId): Timeline {
    return timelines.value[id] ?? emptyTimeline()
  }

  function isFollowing(id: TerminalId): boolean {
    return followingIds.value.includes(id)
  }

  /**
   * Run here was accepted on this chat: it works from now, before the event stream delivers the
   * message. A session that keeps its planning mode shows no running step until the work starts.
   */
  function beginExecution(id: TerminalId): void {
    executionChatId.value = id
    const before = timelineOf(id)
    const after = startTurn(before)
    if (after !== before) timelines.value = { ...timelines.value, [id]: after }
  }

  function executionRunning(taskId: TaskId | null): boolean {
    const chat = chatForTask(taskId)
    return chat !== null && chat.id === executionChatId.value && timelineOf(chat.id).turn !== 'idle'
  }

  function select(id: TerminalId | null): void {
    activeChatId.value = id
  }

  function noteConnection(next: ChatConnection): void {
    connection.value = next
  }

  function isReplayed(id: TerminalId): boolean {
    return replayedIds.value.includes(id)
  }

  function noteReplaying(id: TerminalId): void {
    replayedIds.value = replayedIds.value.filter((replayed) => replayed !== id)
  }

  function noteReplayed(id: TerminalId): void {
    if (!isReplayed(id)) replayedIds.value = [...replayedIds.value, id]
  }

  function chatForTask(taskId: TaskId | null): Terminal | null {
    if (!taskId) return null
    return liveChats.value.find((terminal) => terminal.taskId === taskId) ?? null
  }

  /** The live chat about the project's whole knowledge base, never another session of the project. */
  function knowledgeChatOf(projectId: ProjectId): Terminal | null {
    return liveChats.value.find((terminal) => terminal.projectId === projectId && terminal.mode === 'DISCUSS_KNOWLEDGE') ?? null
  }

  /**
   * The chat to follow for a task: its live one, else the active one when that is the task's own
   * ended chat or belongs to no task.
   */
  function sessionFor(taskId: TaskId | null): Terminal | null {
    const active = activeSession.value
    const ownActive = taskId !== null && active?.taskId === taskId ? active : null
    if (ownActive?.live) return ownActive
    return chatForTask(taskId) ?? ownActive ?? (active?.taskId === null ? active : null)
  }

  function ingest(id: TerminalId, event: ChatEvent): void {
    const before = timelineOf(id)
    const after = foldEvent(before, event)
    if (after === before) return
    timelines.value = { ...timelines.value, [id]: after }
    syncAwaitingPermission(id, after)
    if (id === executionChatId.value && after.turn === 'idle') executionChatId.value = null
    if (event.type === 'ended') void endSession(id)
  }

  /** The session list is fetched on load and on focus only; the event stream is what hears an approval asked or answered. */
  function syncAwaitingPermission(id: TerminalId, timeline: Timeline): void {
    const session = terminals.terminals.find((terminal) => terminal.id === id)
    const awaitingPermission = timeline.pending !== null
    if (!session || session.awaitingPermission === awaitingPermission) return
    terminals.upsert({ ...session, awaitingPermission })
  }

  async function endSession(id: TerminalId): Promise<void> {
    const session = terminals.terminals.find((terminal) => terminal.id === id)
    if (!session?.live) return
    terminals.markEnded(id)
    if (session.taskId) await followNextSession(session.taskId, id)
  }

  /**
   * Waits for the session the server opens next on the task, as a terminal does, and moves to it
   * when the ended one was the active one.
   */
  async function followNextSession(taskId: TaskId, endedId: TerminalId): Promise<void> {
    followingIds.value = [...followingIds.value, endedId]
    try {
      const next = await awaitRenewedSession(taskId, endedId)
      if (!next) return
      terminals.upsert(next)
      if (activeChatId.value !== endedId) return
      if (next.kind === 'CHAT') {
        activeChatId.value = next.id
        return
      }
      activeChatId.value = null
      terminals.select(next.id)
    } finally {
      followingIds.value = followingIds.value.filter((candidate) => candidate !== endedId)
    }
  }

  async function send(id: TerminalId, text: string): Promise<void> {
    await trackSave(sendState, () => sendMessage(id, text))
  }

  async function stop(id: TerminalId): Promise<void> {
    await trackSave(stopState, () => interrupt(id))
  }

  async function allow(id: TerminalId): Promise<void> {
    await answer(id, true)
  }

  async function deny(id: TerminalId): Promise<void> {
    await answer(id, false)
  }

  async function answer(id: TerminalId, allowed: boolean): Promise<void> {
    const pending = timelineOf(id).pending
    if (!pending) return
    await trackSave(answerState, () => answerPermission(id, pending.requestId, allowed))
  }

  return {
    timelines,
    activeChatId,
    activeSession,
    activeTimeline,
    connection,
    liveChats,
    sending,
    answering,
    stopping,
    timelineOf,
    isFollowing,
    beginExecution,
    executionRunning,
    select,
    chatForTask,
    knowledgeChatOf,
    sessionFor,
    noteConnection,
    isReplayed,
    noteReplaying,
    noteReplayed,
    ingest,
    send,
    stop,
    allow,
    deny
  }
})
