<script setup lang="ts">
import { computed, watch } from 'vue'
import DiscussionFrame from './DiscussionFrame.vue'
import AppButton from '@/components/ui/AppButton.vue'
import { useAsyncAction } from '@/composables/useAsyncAction'
import ChatConversation from '@/features/chat/components/ChatConversation.vue'
import { useShownChat } from '@/features/chat/composables/useShownChat'
import { useChatStore } from '@/features/chat/store/chat.store'
import { AsyncTerminalScreen as TerminalScreen } from '@/features/claude/components/AsyncTerminalScreen'
import SessionProviderMark from '@/features/claude/components/SessionProviderMark.vue'
import { SESSION_PROVIDER_LABEL } from '@/features/claude/model/session-provider'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import type { Terminal } from '@/features/claude/model/terminal'

const props = defineProps<{
  session: Terminal
  title: string
  backLabel: string
  submitLabel: string
  submitRequest: string
  submitPrimary: boolean
}>()

const emit = defineEmits<{ hide: [] }>()

defineSlots<{ subject?(): unknown; outcome?(): unknown; note(): unknown }>()

const chat = useChatStore()
const terminals = useTerminalStore()
const { status } = useShownChat()
const { run, isRunning: submitting } = useAsyncAction()

const isChat = computed(() => props.session.kind === 'CHAT')

async function submit(): Promise<void> {
  await run(() => terminals.sendCommand(props.session.id, props.submitRequest))
}

watch(
  () => props.session,
  (session) => {
    if (session.kind === 'CHAT') chat.select(session.id)
  },
  { immediate: true }
)
</script>

<template>
  <DiscussionFrame
    class="h-full"
    :title="title"
    :back-label="backLabel"
    close-label="Hide the discussion (Alt+Esc)"
    close-hint="Hide the discussion (Alt+Esc); it keeps running"
    @close="emit('hide')"
  >
    <template #lead>
      <span class="size-2 shrink-0 rounded-full bg-session" aria-hidden="true" />
    </template>
    <template #mark>
      <span class="inline-flex shrink-0 items-center gap-1.5 text-caption text-text-muted">
        <SessionProviderMark :provider="session.provider" :size="12" />
        {{ SESSION_PROVIDER_LABEL[session.provider] }}
      </span>
    </template>
    <template #subject><slot name="subject" /></template>

    <div class="@container/talk flex min-h-0 flex-1 flex-col bg-canvas" :class="isChat ? '' : 'px-3 py-2'">
      <ChatConversation v-if="isChat" :session="session" :status="status" />
      <TerminalScreen v-else :terminal-id="session.id" />
    </div>

    <template #footer>
      <slot name="outcome" />
      <div class="flex items-center gap-3">
        <slot name="note" />
        <AppButton
          :variant="submitPrimary ? 'primary' : 'secondary'"
          size="sm"
          :loading="submitting"
          data-testid="discussion-submit"
          @click="submit"
        >
          {{ submitLabel }}
        </AppButton>
      </div>
    </template>
  </DiscussionFrame>
</template>
