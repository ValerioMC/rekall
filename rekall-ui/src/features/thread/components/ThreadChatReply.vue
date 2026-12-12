<script setup lang="ts">
import { nextTick, onMounted, ref } from 'vue'
import ChatComposer from '@/features/chat/components/ChatComposer.vue'
import { useChatReplies } from '@/features/chat/composables/useChatReplies'
import { composerState, type ChatStatus } from '@/features/chat/lib/chat-status'
import { useChatStore } from '@/features/chat/store/chat.store'
import type { Terminal } from '@/features/claude/model/terminal'
import ThreadApproval from './ThreadApproval.vue'

/**
 * What the person writes to the live chat of the task: the approval it waits on above the field,
 * which stays paused until that is answered. The field takes focus back after an answer.
 */
const props = withDefaults(defineProps<{ session: Terminal; status: ChatStatus; compact?: boolean; takeFocus?: boolean }>(), {
  takeFocus: true
})

const chat = useChatStore()
const composer = ref<InstanceType<typeof ChatComposer> | null>(null)
const { sendError, answerError, answeredDecision, stopRequested, pending, followingNext, answering, send, stopTurn, answer } = useChatReplies(
  () => props.session,
  () => composer.value?.focus()
)

async function sendAndClear(text: string): Promise<void> {
  if (await send(text)) composer.value?.clear()
}

onMounted(async () => {
  await nextTick()
  if (props.takeFocus && !pending.value) composer.value?.focus()
})

</script>

<template>
  <div class="grid gap-2.5">
    <Transition name="disclosure" @before-leave="(element) => element.setAttribute('inert', '')">
      <ThreadApproval
        v-if="pending"
        :key="pending.requestId"
        :request="pending"
        :provider="session.provider"
        :busy="answering"
        :decision="answeredDecision"
        :error="answerError"
        :compact="compact"
        @allow="answer(true)"
        @deny="answer(false)"
      />
    </Transition>

    <p v-if="status === 'ended'" class="min-h-9 text-small text-text-muted" role="status" data-testid="thread-ended-footer">
      {{ followingNext ? 'Opening the next session…' : 'Session ended' }}
    </p>
    <ChatComposer
      v-show="status !== 'ended' && !pending"
      ref="composer"
      :provider="session.provider"
      :state="composerState(status)"
      :sending="chat.sending"
      :stopping="stopRequested"
      :error="sendError"
      :following-next="followingNext"
      @send="sendAndClear"
      @stop="stopTurn"
    />
  </div>
</template>
