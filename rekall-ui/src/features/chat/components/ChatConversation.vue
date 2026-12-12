<script setup lang="ts">
import { computed } from 'vue'
import ChatReconnectingNotice from './ChatReconnectingNotice.vue'
import ChatSessionFooter from './ChatSessionFooter.vue'
import ChatTimeline from './ChatTimeline.vue'
import { type ChatStatus } from '@/features/chat/lib/chat-status'
import { useChatStore } from '@/features/chat/store/chat.store'
import type { Terminal } from '@/features/claude/model/terminal'

/** One chat's conversation and the answers it waits for, as a log over its footer. */
const props = defineProps<{ session: Terminal; status: ChatStatus }>()

const chat = useChatStore()

const timeline = computed(() => chat.timelineOf(props.session.id))
const followingNext = computed(() => chat.isFollowing(props.session.id))
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <Transition name="fade-quick">
      <ChatReconnectingNotice v-if="status === 'reconnecting'" />
    </Transition>

    <ChatTimeline :items="timeline.items" :following-next="followingNext" />

    <ChatSessionFooter :session="session" :status="status" />
  </div>
</template>
