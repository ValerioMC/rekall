<script setup lang="ts">
import { computed, watch } from 'vue'
import { RouterLink } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import CloseGlyph from '@/components/ui/CloseGlyph.vue'
import ChatConversation from '@/features/chat/components/ChatConversation.vue'
import { useShownChat } from '@/features/chat/composables/useShownChat'
import { useChatStore } from '@/features/chat/store/chat.store'
import { AsyncTerminalScreen as TerminalScreen } from '@/features/claude/components/AsyncTerminalScreen'
import SessionProviderMark from '@/features/claude/components/SessionProviderMark.vue'
import { SESSION_PROVIDER_LABEL } from '@/features/claude/model/session-provider'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import { useAsyncAction } from '@/composables/useAsyncAction'
import type { DiscussionSubject } from '@/features/knowledge/lib/page-discussion'
import type { Terminal } from '@/features/claude/model/terminal'

/**
 * A session talking over one page or waiting proposal, beside it on a wide pane and over the whole
 * Knowledge tab on a narrow one. The developer leads; submitting hands the wording to review.
 */
const props = defineProps<{
  session: Terminal
  subject: DiscussionSubject | null
  /** Where the change this discussion produced waits for a decision; `null` until it exists. */
  reviewPath: string | null
  backLabel: string
}>()

const emit = defineEmits<{ hide: [] }>()

const SUBMIT_REQUEST = 'Submit the revision for review.'

const chat = useChatStore()
const terminals = useTerminalStore()
const { status } = useShownChat()
const { run, isRunning: submitting } = useAsyncAction()

const isChat = computed(() => props.session.kind === 'CHAT')
const submitted = computed(() => props.reviewPath !== null)
const outcome = computed(() =>
  props.session.discussion?.kind === 'change'
    ? 'The existing proposal now has the revised wording.'
    : 'Your saved page will update when you accept the rewrite.'
)

function onKeydown(event: KeyboardEvent): void {
  if (event.key !== 'Escape' || !event.altKey) return
  event.preventDefault()
  emit('hide')
}

async function submit(): Promise<void> {
  await run(() => terminals.sendCommand(props.session.id, SUBMIT_REQUEST))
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
  <section
    class="flex h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-card border border-border-strong bg-surface shadow-[var(--shadow-raised)]"
    aria-label="Page discussion"
    data-testid="knowledge-discussion"
    @keydown="onKeydown"
  >
    <header class="shrink-0 border-b border-border bg-surface-raised px-4 pb-3 pt-3">
      <AppButton
        class="mb-2 -ml-1.5 @min-[72rem]/knowledge:hidden"
        variant="ghost"
        size="sm"
        data-testid="discussion-back"
        @click="emit('hide')"
      >
        <svg
          class="size-3.5"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          stroke-width="1.3"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="m7 4-4 4 4 4M3 8h10" />
        </svg>
        {{ backLabel }}
      </AppButton>
      <div class="flex items-center gap-2.5">
        <span class="size-2 shrink-0 rounded-full bg-session" aria-hidden="true" />
        <h2 class="min-w-0 flex-1 truncate text-title font-semibold text-text">Page discussion</h2>
        <span class="inline-flex shrink-0 items-center gap-1.5 text-caption text-text-muted">
          <SessionProviderMark :provider="session.provider" :size="12" />
          {{ SESSION_PROVIDER_LABEL[session.provider] }}
        </span>
        <button
          class="focus-ring grid size-7 place-items-center rounded-control text-text-subtle transition-colors hover:bg-surface-hover hover:text-text"
          aria-label="Hide the discussion (Alt+Esc)"
          title="Hide the discussion (Alt+Esc); it keeps running"
          data-testid="discussion-hide"
          @click="emit('hide')"
        >
          <CloseGlyph />
        </button>
      </div>
      <p
        v-if="subject"
        class="mt-1.5 flex flex-wrap items-baseline gap-x-2.5 text-small text-text-muted"
        data-testid="discussion-subject"
      >
        <strong class="font-semibold text-text">{{ subject.title }}</strong>
        <span class="text-text-subtle"
          >{{ subject.kind }}<template v-if="subject.area"> · {{ subject.area }}</template></span
        >
      </p>
    </header>

    <div class="@container/talk flex min-h-0 flex-1 flex-col bg-canvas" :class="isChat ? '' : 'px-3 py-2'">
      <ChatConversation v-if="isChat" :session="session" :status="status" />
      <TerminalScreen v-else :terminal-id="session.id" />
    </div>

    <footer class="shrink-0 border-t border-border bg-surface-raised px-4 py-2.5">
      <div
        v-if="submitted"
        class="mb-2.5 rounded-card border border-safe/40 bg-safe-soft px-3.5 py-2.5"
        role="status"
        data-testid="discussion-submitted"
      >
        <p class="flex items-center gap-2 text-small font-semibold text-safe">
          <svg
            class="size-3.5"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            stroke-width="1.5"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="m3 8 3 3 7-7" />
          </svg>
          Revision waiting for review
        </p>
        <p class="mt-0.5 text-small text-text-muted">{{ outcome }}</p>
        <RouterLink v-slot="{ href, navigate }" :to="reviewPath ?? ''" custom>
          <a
            :href="href"
            class="key-gold focus-ring mt-2 inline-flex h-8 items-center rounded-control px-3.5 text-body font-semibold"
            data-testid="discussion-review"
            @click="navigate"
          >
            Review change
          </a>
        </RouterLink>
      </div>
      <div class="flex items-center gap-3">
        <p class="min-w-0 flex-1 text-small text-text-subtle @max-[72rem]/knowledge:invisible">
          {{
            submitted
              ? 'Review the revision in Knowledge → Changes.'
              : 'Agree the wording first, then submit it for review.'
          }}
        </p>
        <AppButton
          :variant="submitted ? 'secondary' : 'primary'"
          size="sm"
          :loading="submitting"
          data-testid="discussion-submit"
          @click="submit"
        >
          Submit revision for review
        </AppButton>
      </div>
    </footer>
  </section>
</template>
