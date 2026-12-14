<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import { sessionTitle } from '@/common/format/session-title'
import SessionProviderMark from '@/features/claude/components/SessionProviderMark.vue'
import { useOpenSessionInPane } from '@/features/claude/composables/useOpenSessionInPane'
import { SESSION_PROVIDER_LABEL } from '@/features/claude/model/session-provider'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import { useConsoleStore } from '@/stores/console.store'
import { usePeekedChat } from '../composables/usePeekedChat'
import { useTaskThread } from '../composables/useTaskThread'
import { planPosition, planRailGroups } from '../lib/plan-rail'
import { lastMilestone } from '../lib/last-milestone'
import { peekReading } from '../lib/peek-entries'
import { sessionWindows } from '../lib/session-windows'
import type { TaskStatus } from '../lib/status-of-task'
import { lastLine, placeWord } from '../lib/status-words'
import StatusDot from './StatusDot.vue'
import StatusTube from './StatusTube.vue'
import StatusWord from './StatusWord.vue'
import ThreadComposer from './ThreadComposer.vue'
import ThreadEntryRow from './ThreadEntryRow.vue'

/**
 * The thread of one task over the page, from the dock's status: its title and newest line, its
 * newest entries, the approval it waits on and the field to answer it. It lands on the control the status asked for (the approval
 * card, or the review key) and the field otherwise; Shift+Enter outside the field opens the full thread.
 */
const props = defineProps<{ status: TaskStatus; now: number }>()

const emit = defineEmits<{ close: []; 'open-thread': []; 'open-sessions': [] }>()

const store = useConsoleStore()
const terminals = useTerminalStore()
const router = useRouter()
const openInPane = useOpenSessionInPane()

const root = ref<HTMLElement | null>(null)
const reviewKey = ref<{ $el: HTMLElement } | null>(null)

const session = computed(() => props.status.session)
const entries = useTaskThread(() => props.status.taskId)
const chatStatus = usePeekedChat(session)
const reading = computed(() => peekReading(entries.value))

const steps = computed(() => store.steps.filter((step) => step.taskId === props.status.taskId))
const taskSessions = computed(() => terminals.terminals.filter((terminal) => terminal.taskId === props.status.taskId))
const live = computed(() => session.value.live)
const liveChat = computed(() => (live.value && session.value.kind === 'CHAT' ? session.value : null))
const liveTerminal = computed(() => (live.value && session.value.kind === 'TERMINAL' ? session.value : null))
const position = computed(() => planPosition(steps.value, planRailGroups(steps.value, sessionWindows(steps.value, taskSessions.value), liveChat.value !== null)))

const title = computed(() => session.value.taskTitle ?? sessionTitle(session.value))
const newestLine = computed(() => lastLine(props.status, lastMilestone(entries.value), props.now))
const place = computed(() => placeWord(props.status))
const sessionNumber = computed(() => (position.value.sessionOrdinal ? `Session ${position.value.sessionOrdinal}` : null))
const providerName = computed(() => SESSION_PROVIDER_LABEL[session.value.provider])
const claim = computed(() => store.reviewQueue.find((item) => item.taskId === props.status.taskId) ?? null)
const reviewLabel = computed(() => (props.status.place?.stepNumber ? `Review step ${props.status.place.stepNumber}` : 'Review'))
const takesReviewFocus = computed(() => props.status.action === 'review' && claim.value !== null)

function review(): void {
  if (claim.value) void router.push({ name: 'review', params: { key: claim.value.key } })
}

function onKeydown(event: KeyboardEvent): void {
  const typing = event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLInputElement
  if (event.key !== 'Enter' || !event.shiftKey || typing || event.isComposing) return
  event.preventDefault()
  emit('open-thread')
}

onMounted(async () => {
  await nextTick()
  if (takesReviewFocus.value) reviewKey.value?.$el.focus()
  else if (!root.value?.contains(document.activeElement)) root.value?.focus()
})
</script>

<template>
  <section
    id="dock-panel-peek"
    ref="root"
    class="focus-ring flex max-h-[min(75dvh,480px)] flex-col overflow-hidden rounded-card border border-border-strong bg-surface shadow-modal"
    role="dialog"
    :aria-label="`${status.code}, live`"
    tabindex="-1"
    data-testid="thread-peek"
    @keydown="onKeydown"
  >
    <header class="flex shrink-0 items-start gap-2.5 border-b border-border py-3 pr-2 pl-3.5">
      <span class="relative mt-px grid size-7 shrink-0 place-items-center rounded-full bg-canvas shadow-[inset_0_0_0_1px_var(--color-border-strong)]">
        <SessionProviderMark :provider="session.provider" :size="16" />
        <StatusDot :state="status.state" class="absolute -right-0.5 -bottom-0.5" />
        <span class="sr-only">{{ providerName }}</span>
      </span>
      <div class="min-w-0 flex-1">
        <h2 class="truncate text-body leading-snug font-semibold text-text" data-testid="thread-peek-title">{{ title }}</h2>
        <p class="mt-1 flex items-center gap-2 text-caption whitespace-nowrap text-text-muted">
          <span class="font-mono text-anchor" data-testid="thread-peek-code">{{ status.code }}</span>
          <span v-if="place">{{ place }}</span>
          <StatusTube v-if="status.stepStates.length" :steps="status.stepStates" />
          <StatusWord :status="status" />
          <span v-if="sessionNumber">{{ sessionNumber }}</span>
        </p>
        <p class="mt-1 truncate text-small text-text-muted" data-testid="thread-peek-last">{{ newestLine }}</p>
      </div>
      <AppButton
        variant="quiet"
        size="sm"
        class="shrink-0"
        title="Open the full thread (Shift+Enter)"
        aria-keyshortcuts="Shift+Enter"
        data-testid="thread-peek-full"
        @click="emit('open-thread')"
      >
        Full thread
      </AppButton>
      <button
        type="button"
        class="focus-ring grid size-7 shrink-0 place-items-center rounded-full text-text-subtle transition-colors duration-(--motion-quick) hover:bg-surface-raised hover:text-text"
        aria-label="Close"
        data-testid="thread-peek-close"
        @click="emit('close')"
      >
        <svg class="size-3" viewBox="0 0 12 12" fill="none" aria-hidden="true">
          <path d="M3 3l6 6M9 3l-6 6" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
        </svg>
      </button>
    </header>

    <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3.5 py-1" data-testid="thread-peek-body">
      <button
        v-if="reading.earlier > 0"
        type="button"
        class="focus-ring my-1.5 -ml-1.5 flex min-h-7 items-center gap-1.5 rounded-control px-1.5 text-small text-text-muted transition-colors duration-(--motion-quick) hover:bg-surface-raised hover:text-text"
        data-testid="thread-peek-earlier"
        @click="emit('open-thread')"
      >
        {{ reading.earlier }} earlier {{ reading.earlier === 1 ? 'entry' : 'entries' }}
      </button>
      <ol v-if="reading.shown.length > 0" class="flex flex-col">
        <ThreadEntryRow
          v-for="(entry, index) in reading.shown"
          :key="entry.key"
          :entry="entry"
          :first="index === 0"
          :last="index === reading.shown.length - 1"
          :arriving="false"
          compact
        />
      </ol>
      <p v-else class="py-3 text-small text-text-muted" data-testid="thread-peek-empty">Nothing is recorded on this task yet.</p>
    </div>

    <div v-if="takesReviewFocus" class="shrink-0 border-t border-border px-3.5 py-3">
      <AppButton ref="reviewKey" variant="primary" data-testid="thread-peek-review" @click="review">{{ reviewLabel }}</AppButton>
    </div>

    <ThreadComposer
      v-if="status.taskId && (liveChat || liveTerminal)"
      class="border-t border-border"
      :task-id="status.taskId"
      :session="liveChat"
      :status="chatStatus"
      :terminal="liveTerminal"
      :position="position"
      :on-opened="openInPane"
      :take-focus="!takesReviewFocus"
      compact
    />
    <p v-else class="shrink-0 border-t border-border px-3.5 py-3 text-small text-text-muted" role="status" data-testid="thread-peek-ended">
      The session ended. The full thread keeps what it did.
    </p>

    <footer class="flex shrink-0 items-center justify-between gap-3 border-t border-border py-1.5 pr-3.5 pl-2 text-caption text-text-subtle">
      <button
        type="button"
        class="focus-ring flex min-h-6 items-center rounded-control px-1.5 text-text-muted transition-colors duration-(--motion-quick) hover:bg-surface-raised hover:text-text"
        data-testid="thread-peek-all"
        @click="emit('open-sessions')"
      >
        All sessions
      </button>
      <span class="whitespace-nowrap @max-[56rem]:hidden"><kbd class="text-micro">Esc</kbd> closes · <kbd class="text-micro">Shift</kbd> <kbd class="text-micro">Enter</kbd> full thread</span>
    </footer>
  </section>
</template>
