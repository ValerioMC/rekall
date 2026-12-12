<script setup lang="ts">
import { computed } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import { useRunHere } from '@/features/chat/composables/useRunHere'
import type { ChatStatus } from '@/features/chat/lib/chat-status'
import SessionProviderMark from '@/features/claude/components/SessionProviderMark.vue'
import { useNextSessionProvider } from '@/features/claude/composables/useNextSessionProvider'
import { useOpenSession } from '@/features/claude/composables/useOpenSession'
import { SESSION_PROVIDER_LABEL } from '@/features/claude/model/session-provider'
import type { Terminal } from '@/features/claude/model/terminal'
import type { TaskId } from '@/model/branded'
import { chatStateWord, providerReason, stepPlace } from '../lib/composer-words'
import type { PlanPosition } from '../lib/plan-rail'
import ThreadChatReply from './ThreadChatReply.vue'
import ThreadLiveDot from './ThreadLiveDot.vue'

/**
 * Where the person writes to the task. A live chat takes the field, a live terminal can only be
 * opened, and with no session the key names the provider that would start and why.
 */
const props = withDefaults(defineProps<{
  taskId: TaskId
  /** The live chat session of the task, or null. */
  session: Terminal | null
  status: ChatStatus
  /** The live terminal session of the task, or null. */
  terminal: Terminal | null
  position: PlanPosition
  onOpened: (session: Terminal) => void
  /** The peek's footer: no rule above, the width of its sheet and no live line, which its header already says. */
  compact?: boolean
  /** False when something else of the peek is the control to land on. */
  takeFocus?: boolean
}>(), { takeFocus: true })

const openSession = useOpenSession()
const planned = useNextSessionProvider(() => props.taskId)
const { selectedTask, provider, folder, isRunning, openHere } = useRunHere((opened) => props.onOpened(opened))

const place = computed(() => stepPlace(props.position))
const attached = computed(() => props.session ?? props.terminal)
const attachedLine = computed(() => {
  const live = attached.value
  if (!live) return null
  const ordinal = props.position.sessionOrdinal ? `session ${props.position.sessionOrdinal}` : null
  const state = props.session ? chatStateWord(props.status) : 'terminal session'
  return [ordinal, place.value, state].filter((part): part is string => part !== null).join(' · ')
})
const reason = computed(() => providerReason(provider.value, planned.value, props.position))
</script>

<template>
  <div
    class="shrink-0 bg-canvas pt-2.5 pb-3"
    :class="compact ? 'px-3.5' : 'border-t border-border px-[calc(var(--thread-padding,1rem)+var(--thread-gutter,0px))]'"
    data-testid="thread-composer"
  >
    <div class="mx-auto grid min-w-0 gap-2" :class="!compact && 'max-w-(--thread-lane) pl-[calc(28px+0.625rem)]'">
      <p v-if="!compact" class="flex min-h-[22px] flex-wrap items-center gap-x-2 text-small text-text-muted" data-testid="thread-live-line">
        <template v-if="attached">
          <ThreadLiveDot />
          <SessionProviderMark :provider="attached.provider" :size="14" />
          <b class="font-medium text-text">{{ SESSION_PROVIDER_LABEL[attached.provider] }}</b>
          <span>{{ attachedLine }}</span>
        </template>
        <template v-else>
          <span class="size-2 shrink-0 rounded-full bg-border-strong" aria-hidden="true" />
          <span>No session is live on this task.<template v-if="place"> It is at {{ place }}.</template></span>
        </template>
      </p>

      <ThreadChatReply v-if="session" :session="session" :status="status" :compact="compact" :take-focus="takeFocus" />

      <div v-else-if="terminal" class="flex flex-wrap items-center gap-3 rounded-control border border-border bg-surface px-3 py-2">
        <p class="min-w-0 flex-1 text-small text-text-muted">This session runs in a terminal. Type there.</p>
        <AppButton variant="primary" data-testid="thread-open-terminal" @click="openSession(terminal)">Open terminal</AppButton>
      </div>

      <template v-else>
        <div class="flex flex-wrap items-center gap-3">
          <SessionProviderMark :provider="provider" :size="14" />
          <AppButton v-if="selectedTask && folder" variant="primary" :loading="isRunning" data-testid="thread-continue" @click="openHere">
            Continue in a new {{ SESSION_PROVIDER_LABEL[provider] }} session
          </AppButton>
          <RouterLink
            v-else-if="selectedTask"
            :to="`/projects/${selectedTask.projectId}`"
            class="focus-ring inline-flex items-center gap-1.5 rounded-control border border-warn/40 bg-warn-soft px-3 py-1.5 text-caption font-medium text-warn"
            data-testid="thread-set-folder"
          >
            Set this project's folder on its page first
            <span aria-hidden="true">&rarr;</span>
          </RouterLink>
        </div>
        <p class="max-w-[64ch] text-caption text-text-subtle" data-testid="thread-provider-reason">
          <b class="font-medium text-text-muted">Why {{ SESSION_PROVIDER_LABEL[provider] }}.</b> {{ reason }}
        </p>
      </template>
    </div>
  </div>
</template>
