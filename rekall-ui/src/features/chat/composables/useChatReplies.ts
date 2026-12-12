import { computed, nextTick, ref, watch } from 'vue'
import { failureMessage } from '@/features/chat/lib/failure-message'
import { useChatStore } from '@/features/chat/store/chat.store'
import type { Terminal } from '@/features/claude/model/terminal'

/**
 * What the person says to a chat session: a message, a stop, the allow or deny of a tool call. The
 * field gets focus back once an approval is answered; a failed answer keeps its message in view.
 */
export function useChatReplies(session: () => Terminal, focusField: () => void) {
  const chat = useChatStore()

  const sendError = ref<string | null>(null)
  const answerError = ref<string | null>(null)
  const answeredRequestId = ref<string | null>(null)
  const answeredDecision = ref<'allow' | 'deny' | null>(null)
  const stopRequested = ref(false)

  const timeline = computed(() => chat.timelineOf(session().id))
  const pending = computed(() => timeline.value.pending)
  const followingNext = computed(() => chat.isFollowing(session().id))
  const answering = computed(
    () => chat.answering || (pending.value !== null && answeredRequestId.value === pending.value.requestId)
  )

  async function send(text: string): Promise<boolean> {
    sendError.value = null
    try {
      await chat.send(session().id, text)
      return true
    } catch (error) {
      sendError.value = failureMessage(error)
      return false
    }
  }

  async function stopTurn(): Promise<void> {
    sendError.value = null
    stopRequested.value = true
    try {
      await chat.stop(session().id)
    } catch (error) {
      stopRequested.value = false
      sendError.value = failureMessage(error)
    }
  }

  async function answer(allowed: boolean): Promise<void> {
    const request = pending.value
    if (!request) return
    answerError.value = null
    answeredDecision.value = allowed ? 'allow' : 'deny'
    try {
      if (allowed) await chat.allow(session().id)
      else await chat.deny(session().id)
      answeredRequestId.value = request.requestId
    } catch (error) {
      answeredDecision.value = null
      answerError.value = failureMessage(error)
    }
  }

  watch(
    () => session().id,
    () => {
      sendError.value = null
      answerError.value = null
      answeredDecision.value = null
      stopRequested.value = false
    }
  )

  watch(
    () => timeline.value.turn,
    (turn) => {
      if (turn !== 'working') stopRequested.value = false
    }
  )

  watch(pending, async (request, previous) => {
    answerError.value = null
    if (!request || request.requestId !== previous?.requestId) answeredDecision.value = null
    if (request || !previous) return
    await nextTick()
    focusField()
  })

  return { sendError, answerError, answeredDecision, stopRequested, pending, followingNext, answering, send, stopTurn, answer }
}
