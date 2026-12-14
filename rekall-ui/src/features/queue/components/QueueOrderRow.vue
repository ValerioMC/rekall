<script setup lang="ts">
/**
 * One task in the run queue's order: its place, its bead on the rail, what it is and where it has
 * got to, and the moves it allows. Only a waiting task moves or comes off; the running one is
 * watched, not removed. A task with a checklist counts its steps and lists them under it: open
 * for the running task unless the person closed it, collapsed for the others unless they opened it.
 */
import { computed, ref } from 'vue'
import SessionProviderMark from '@/features/claude/components/SessionProviderMark.vue'
import { SESSION_PROVIDER_LABEL, sessionViewLabel, type SessionProvider } from '@/features/claude/model/session-provider'
import type { Terminal } from '@/features/claude/model/terminal'
import AppButton from '@/components/ui/AppButton.vue'
import QueueBead from '@/features/queue/components/QueueBead.vue'
import { ACCOUNT_DEFAULT, queueLaunchLabels } from '@/features/queue/model/queue-launch'
import QueueStepList from '@/features/queue/components/QueueStepList.vue'
import {
  finishedNote,
  isSettled,
  stepProgress,
  unqueuedDependencies,
  waitingNote,
  type RunQueueItem,
  type RunQueueItemState
} from '@/features/queue/model/runQueue'

const props = defineProps<{
  item: RunQueueItem
  position: number
  blockingSession?: Terminal | null
  activeProvider?: SessionProvider
  last: boolean
  live: boolean
  busy: boolean
  canMoveEarlier: boolean
  canMoveLater: boolean
}>()

defineEmits<{ move: [delta: -1 | 1]; remove: []; watch: []; open: [] }>()

const chosenOpen = ref<boolean | null>(null)
const stepsOpen = computed(() => chosenOpen.value ?? props.item.state === 'RUNNING')
const progress = computed(() => stepProgress(props.item))
const stepListId = computed(() => `queue-steps-${props.item.id}`)
const reason = computed(() => finishedNote(props.item) ?? props.item.detail ?? waitingNote(props.item))
const launchLabels = computed(() => queueLaunchLabels(props.item))
const TAG_CLASS = 'inline-flex max-w-full items-center gap-1 rounded-key border border-border bg-surface-raised px-1.5 text-caption leading-5 text-text-muted'
const unqueued = computed(() => unqueuedDependencies(props.item))

function toggleSteps(): void {
  chosenOpen.value = !stepsOpen.value
}

const STATE_WORD: Readonly<Record<RunQueueItemState, string>> = {
  QUEUED: 'Waiting',
  RUNNING: 'Running',
  FINISHED: 'Finished',
  SKIPPED: 'Skipped',
  FAILED: 'Failed'
}

const STATE_TONE: Readonly<Record<RunQueueItemState, string>> = {
  QUEUED: 'text-text-subtle',
  RUNNING: 'text-accent',
  FINISHED: 'text-safe',
  SKIPPED: 'text-filed',
  FAILED: 'text-danger'
}

const MOVE_BUTTON =
  'focus-ring grid size-7 place-items-center rounded-control text-text-subtle transition-colors hover:bg-surface-raised hover:text-text disabled:opacity-30'
</script>

<template>
  <li
    class="group relative grid grid-cols-[22px_16px_minmax(0,1fr)] items-start gap-x-2.5 rounded-control py-2 pr-1 transition-colors duration-(--motion-quick) @min-[25rem]/queue-order:grid-cols-[22px_16px_minmax(0,1fr)_auto]"
    :class="item.state === 'RUNNING' ? 'bg-accent-soft' : ''"
    :data-state="item.state"
    data-testid="run-queue-item"
  >
    <span class="pt-0.5 text-right font-mono text-caption tabular-nums text-text-subtle">{{ position }}</span>

    <span class="relative row-span-2 flex h-full justify-center pt-[5px] @min-[25rem]/queue-order:row-span-1">
      <QueueBead :state="item.state" size="md" :live="live" />
      <!-- The rail below a bead is solid once the run has passed it: that bead has had its turn. -->
      <span
        v-if="!last"
        class="absolute bottom-[-10px] top-[20px] w-px"
        :class="isSettled(item.state) ? 'bg-border-strong' : 'bg-border'"
        aria-hidden="true"
      />
    </span>

    <span class="flex min-w-0 flex-col gap-0.5">
      <button
        type="button"
        class="focus-ring w-fit max-w-full rounded-control text-left text-body font-medium text-text [overflow-wrap:anywhere] transition-colors hover:text-accent"
        :aria-label="`Open ${item.taskTitle}`"
        data-testid="run-queue-open"
        @click="$emit('open')"
      >
        {{ item.taskTitle }}
      </button>
      <span class="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5 text-caption">
        <span class="max-w-full font-mono text-anchor [overflow-wrap:anywhere]">{{ item.anchor }}</span>
        <span class="shrink-0 transition-colors duration-(--motion-quick)" :class="STATE_TONE[item.state]">{{ STATE_WORD[item.state] }}</span>
      </span>
      <span class="mt-1 flex min-w-0 flex-wrap items-center gap-1" role="group" aria-label="Saved launch settings">
        <span class="mr-1 text-caption text-text-muted">Saved launch</span>
        <span :class="TAG_CLASS" data-testid="run-queue-provider">
          <SessionProviderMark :provider="item.provider" :size="12" />
          {{ SESSION_PROVIDER_LABEL[item.provider] }}
        </span>
        <span v-if="launchLabels.model === ACCOUNT_DEFAULT.label && launchLabels.effort === ACCOUNT_DEFAULT.label" :class="TAG_CLASS" data-testid="run-queue-model">Account defaults</span>
        <template v-else>
          <span :class="TAG_CLASS" data-testid="run-queue-model" title="Model">{{ launchLabels.model }}</span>
          <span :class="TAG_CLASS" data-testid="run-queue-effort" title="Effort">{{ launchLabels.effort }}</span>
        </template>
      </span>
      <span v-if="activeProvider && activeProvider !== item.provider" class="mt-1 flex flex-wrap items-center gap-1 text-caption" data-testid="run-queue-active-provider">
        <span class="mr-1 font-medium text-text">Active</span>
        <SessionProviderMark :provider="activeProvider" :size="12" />
        {{ SESSION_PROVIDER_LABEL[activeProvider] }}
      </span>
      <span v-if="reason" class="mt-0.5 text-caption leading-snug text-text-muted [overflow-wrap:anywhere]" data-testid="run-queue-reason">{{ reason }}</span>
      <span
        v-for="wait in unqueued"
        :key="wait.anchor"
        class="text-caption leading-snug text-warn"
        data-testid="run-queue-unqueued"
      >
        {{ wait.anchor }} is not in the queue. Add it, or accept it by hand, or this task will not start.
      </span>
      <button
        v-if="item.steps.length"
        type="button"
        class="focus-ring -my-3 -ml-2 flex min-h-11 w-fit items-center gap-1.5 whitespace-nowrap rounded-control px-2 font-mono text-caption tabular-nums text-text-muted transition-colors hover:text-text"
        :aria-expanded="stepsOpen"
        :aria-controls="stepListId"
        data-testid="queue-steps-toggle"
        @click="toggleSteps"
      >
        <svg
          class="size-3 transition-transform"
          :class="stepsOpen ? 'rotate-90' : ''"
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
        >
          <path d="M6 4l4 4-4 4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
        {{ progress.settled }} of {{ progress.total }} {{ progress.total === 1 ? 'step' : 'steps' }}
      </button>
      <Transition name="step-list">
        <QueueStepList v-if="item.steps.length && stepsOpen" :steps="item.steps" :live="live" :list-id="stepListId" />
      </Transition>
    </span>

    <span class="col-start-3 flex flex-wrap items-center gap-0.5 self-center @min-[25rem]/queue-order:col-start-4">
      <template v-if="item.state === 'QUEUED'">
        <button
          type="button"
          :class="MOVE_BUTTON"
          :aria-label="`Move ${item.taskTitle} earlier`"
          :disabled="busy || !canMoveEarlier"
          data-testid="run-queue-up"
          @click="$emit('move', -1)"
        >
          <svg class="size-3.5" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M4 10l4-4 4 4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>
        <button
          type="button"
          :class="MOVE_BUTTON"
          :aria-label="`Move ${item.taskTitle} later`"
          :disabled="busy || !canMoveLater"
          data-testid="run-queue-down"
          @click="$emit('move', 1)"
        >
          <svg class="size-3.5" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M4 6l4 4 4-4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>
        <AppButton
          variant="danger-quiet"
          size="sm"
          :disabled="busy"
          :aria-label="`Take ${item.taskTitle} off the queue`"
          data-testid="run-queue-remove"
          @click="$emit('remove')"
        >
          Remove
        </AppButton>
      </template>
      <AppButton
        v-else-if="item.state === 'RUNNING'"
        variant="secondary"
        size="sm"
        data-testid="run-queue-watch"
        @click="$emit('watch')"
      >
        Watch session
      </AppButton>
      <AppButton v-else-if="blockingSession" variant="secondary" size="sm" @click="$emit('watch')">
        Open {{ SESSION_PROVIDER_LABEL[blockingSession.provider] }} {{ sessionViewLabel(blockingSession.kind) }}
      </AppButton>
    </span>
  </li>
</template>

<style scoped>
.step-list-leave-active {
  position: static;
  width: auto;
}

:root[data-motion='reduced'] .step-list-enter-active,
:root[data-motion='reduced'] .step-list-leave-active {
  transition: none;
}
</style>
