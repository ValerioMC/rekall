<script setup lang="ts">
import { nextTick, onMounted, ref } from 'vue'
import ChatApprovalCard from './ChatApprovalCard.vue'
import ChatComposer from './ChatComposer.vue'
import { useChatReplies } from '@/features/chat/composables/useChatReplies'
import { composerState, type ChatStatus } from '@/features/chat/lib/chat-status'
import { useChatStore } from '@/features/chat/store/chat.store'
import type { Terminal } from '@/features/claude/model/terminal'

/**
 * What the person answers a chat with: the allow or deny of a tool call and the message field, with
 * stop. Under a container named `talk` it reads as a centred column and keeps clear of the dock.
 */
const props = defineProps<{ session: Terminal; status: ChatStatus }>()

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
  if (!pending.value) composer.value?.focus()
})
</script>

<template>
  <div class="shrink-0 border-t border-border">
    <div class="mx-auto w-full max-w-[748px] px-4 pt-3 pb-2 @min-[560px]/talk:px-6 @max-[1100px]/talk:pb-3">
      <Transition name="disclosure" @before-leave="(element) => element.setAttribute('inert', '')">
        <ChatApprovalCard
          v-if="pending"
          :key="pending.requestId"
          class="mb-2"
          :request="pending"
          :provider="session.provider"
          :busy="answering"
          :decision="answeredDecision"
          :error="answerError"
          @allow="answer(true)"
          @deny="answer(false)"
        />
      </Transition>

      <p v-if="status === 'ended'" class="min-h-9 pb-2 text-small text-text-muted @max-[1100px]/talk:pl-36" role="status" data-testid="chat-ended-footer">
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
  </div>
</template>
