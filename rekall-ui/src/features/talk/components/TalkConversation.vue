<script setup lang="ts">
import { computed, onMounted, shallowRef } from 'vue'
import ChatMessage from '@/features/chat/components/ChatMessage.vue'
import type { ChatStatus } from '@/features/chat/lib/chat-status'
import { SESSION_PROVIDER_LABEL, type SessionProvider } from '@/features/claude/model/session-provider'
import TalkIntro from '@/features/talk/components/TalkIntro.vue'
import TalkSaid from '@/features/talk/components/TalkSaid.vue'
import { useSpokenHighlight } from '@/features/talk/composables/useSpokenHighlight'
import { useSpokenView } from '@/features/talk/composables/useSpokenView'
import type { TalkHeading } from '@/features/talk/composables/useTalkHeading'
import type { SpokenPlace } from '@/features/talk/lib/spoken-lines'
import type { TalkEntry } from '@/features/talk/lib/talk-entries'
import ThreadLiveDot from '@/features/thread/components/ThreadLiveDot.vue'
import type { ProjectId } from '@/model/branded'

/** What was sent and what came back. Tool work is one line that says the session is working. */
const props = defineProps<{
  heading: TalkHeading
  projectId: ProjectId
  entries: readonly TalkEntry[]
  provider: SessionProvider
  status: ChatStatus
  stopping: boolean
  spoken: SpokenPlace | null
}>()

const emit = defineEmits<{ stop: [] }>()

const scroller = shallowRef<HTMLElement | null>(null)
const lit = useSpokenHighlight(scroller, () => props.spoken)
const { onScroll, jumpToLatest } = useSpokenView(scroller, {
  entries: () => props.entries,
  spoken: () => props.spoken,
  lit: () => lit.value,
  asksApproval: () => props.status === 'waiting'
})

/** What the panel opened on is already there: only what comes in while it is read arrives. */
const presentAtOpening = new Set(props.entries.map(({ key }) => key))

const progress = computed(() => {
  if (props.status === 'working') return `${SESSION_PROVIDER_LABEL[props.provider]} is working`
  if (props.status === 'connecting') return 'Connecting…'
  return props.status === 'reconnecting' ? 'Reconnecting, nothing is lost' : null
})

onMounted(jumpToLatest)
</script>

<template>
  <div
    ref="scroller"
    class="flex min-h-0 flex-auto flex-col gap-3 overflow-y-auto overscroll-contain p-3.5"
    data-testid="talk-conversation"
    @scroll="onScroll"
  >
    <TalkIntro v-if="entries.length === 0" :heading="heading" :project-id="projectId" />
    <template v-for="entry in entries" :key="entry.key">
      <TalkSaid v-if="entry.kind === 'said'" :class="!presentAtOpening.has(entry.key) && 'talk-lift'" :passages="entry.passages" />
      <ChatMessage v-else-if="entry.kind === 'typed'" role="user" :text="entry.text" complete />
      <ChatMessage
        v-else
        :class="!presentAtOpening.has(entry.key) && 'thread-arrive'"
        role="assistant"
        :text="entry.text"
        :complete="entry.complete"
        :data-answer="entry.key"
      />
    </template>
    <p v-if="progress" class="flex min-h-7 items-center gap-2 text-small text-session-strong" role="status" data-testid="talk-progress">
      <ThreadLiveDot />
      {{ progress }}
      <button
        v-if="status === 'working'"
        type="button"
        class="key-quiet focus-ring ml-auto h-7 rounded-control px-3 text-small"
        :disabled="stopping"
        data-testid="talk-stop"
        @click="emit('stop')"
      >
        Stop
      </button>
    </p>
    <slot />
  </div>
</template>

<style scoped>
.talk-lift {
  animation: talk-lift var(--motion-move) var(--ease-enter);
}

@keyframes talk-lift {
  from {
    opacity: 0;
    transform: translateY(1.25rem);
  }
}
</style>
