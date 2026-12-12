<script setup lang="ts">
import { computed, ref } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import ChatTimeline from '@/features/chat/components/ChatTimeline.vue'
import { useChatStore } from '@/features/chat/store/chat.store'
import { SESSION_PROVIDER_LABEL } from '@/features/claude/model/session-provider'
import type { Terminal } from '@/features/claude/model/terminal'

/** Today's chat of the live session shown inside the thread's pane. Esc or the back key leaves it. */
const props = defineProps<{ session: Terminal }>()

const emit = defineEmits<{ back: [] }>()

const chat = useChatStore()
const root = ref<HTMLElement | null>(null)
const timeline = computed(() => chat.timelineOf(props.session.id))
const followingNext = computed(() => chat.isFollowing(props.session.id))

function focus(): void {
  root.value?.focus({ preventScroll: true })
}

defineExpose({ focus })
</script>

<template>
  <div ref="root" class="@container/talk flex min-h-0 flex-1 flex-col focus-visible:outline-none" tabindex="-1" data-testid="thread-full-chat" @keydown.esc.stop="emit('back')">
    <div class="flex shrink-0 items-center gap-3 border-b border-border px-4 py-1.5 @min-[60rem]/thread:px-6">
      <AppButton variant="quiet" size="sm" data-testid="thread-full-chat-back" @click="emit('back')">
        <span aria-hidden="true">&larr;</span> Back to the thread
      </AppButton>
      <p class="min-w-0 truncate text-small text-text-muted">Full chat of the {{ SESSION_PROVIDER_LABEL[session.provider] }} session</p>
    </div>
    <ChatTimeline :items="timeline.items" :following-next="followingNext" />
  </div>
</template>
