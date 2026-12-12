<script setup lang="ts">
import { computed, ref } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import SessionProviderMark from '@/features/claude/components/SessionProviderMark.vue'
import { SESSION_PROVIDER_LABEL } from '@/features/claude/model/session-provider'
import { useTaskThread } from '../composables/useTaskThread'
import { lastMilestone } from '../lib/last-milestone'
import type { TaskStatus } from '../lib/status-of-task'
import { actionWord, lastLine, placeWord, stateWord } from '../lib/status-words'
import StatusDot from './StatusDot.vue'
import StatusTube from './StatusTube.vue'

/**
 * The status of the work that needs the person most, in the dock's corner: who is working, where
 * the plan stands, what the session is doing, and the one key that does what waits. At most one
 * key, and the only amber one on screen. Below 56rem the last line and the tube leave.
 */
const props = defineProps<{ status: TaskStatus; now: number; open: boolean; controls: string }>()

const emit = defineEmits<{ press: [] }>()

const thread = useTaskThread(() => props.status.taskId)
const line = computed(() => lastLine(props.status, lastMilestone(thread.value), props.now))
const place = computed(() => placeWord(props.status))
const providerName = computed(() => SESSION_PROVIDER_LABEL[props.status.session.provider])
const openLabel = computed(() => `Open the live status of ${props.status.code}: ${stateWord(props.status)}`)

const main = ref<HTMLButtonElement | null>(null)
const key = ref<{ $el: HTMLElement } | null>(null)

function focusWhatWaits(): void {
  const target = key.value?.$el ?? main.value
  target?.focus()
}

defineExpose({ focusWhatWaits })
</script>

<template>
  <div
    class="status-arrive flex h-14 max-w-full items-center overflow-hidden rounded-full border border-border-strong bg-surface shadow-lift @max-[56rem]:h-12"
    role="group"
    aria-label="Live status"
    data-testid="dock-status"
    :data-state="status.state"
  >
    <button
      ref="main"
      type="button"
      class="status-main focus-ring flex min-w-0 items-center gap-2.5 self-stretch pr-3.5 pl-3 text-left transition-colors duration-(--motion-quick) hover:bg-surface-raised aria-expanded:bg-surface-raised"
      :aria-expanded="open"
      :aria-controls="controls"
      :aria-label="openLabel"
      data-testid="terminal-dock-toggle"
      @click="emit('press')"
    >
      <span class="relative grid size-8 shrink-0 place-items-center rounded-full bg-canvas shadow-[inset_0_0_0_1px_var(--color-border-strong)]">
        <SessionProviderMark :provider="status.session.provider" :size="18" />
        <StatusDot :state="status.state" class="absolute -right-0.5 -bottom-0.5" />
        <span class="sr-only">{{ providerName }}</span>
      </span>
      <span class="grid min-w-0 gap-px leading-snug">
        <span class="flex items-center gap-2 text-small whitespace-nowrap">
          <span class="font-mono text-caption text-text-subtle" data-testid="dock-status-code">{{ status.code }}</span>
          <span v-if="place" class="text-text-muted" data-testid="dock-status-place">{{ place }}</span>
          <span class="status-state font-semibold" :data-state="status.state" data-testid="dock-status-state">{{ stateWord(status) }}</span>
          <StatusTube v-if="status.stepStates.length" :steps="status.stepStates" class="@max-[56rem]:hidden" />
        </span>
        <span class="max-w-[300px] truncate text-caption text-text-muted @max-[56rem]:hidden" data-testid="dock-status-last">{{ line }}</span>
      </span>
      <svg class="size-3.5 shrink-0 text-text-subtle transition-transform duration-(--motion-quick) ease-(--ease-move) status-chevron" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="m4 10 4-4 4 4" />
      </svg>
    </button>
    <AppButton
      v-if="status.action"
      ref="key"
      variant="primary"
      size="sm"
      class="mr-2.5 ml-0.5 shrink-0"
      data-testid="dock-status-key"
      @click="emit('press')"
    >
      {{ actionWord(status.action) }}
    </AppButton>
  </div>
</template>

<style scoped>
.status-state[data-state='working'],
.status-state[data-state='review'] {
  color: var(--color-session);
}

.status-state[data-state='waiting'] {
  color: var(--color-accent-strong);
}

.status-state[data-state='stuck'] {
  color: var(--color-warn);
}

.status-state[data-state='idle'] {
  color: var(--color-text-muted);
}

.status-state[data-state='ended'] {
  color: var(--color-danger);
}

.status-main[aria-expanded='true'] .status-chevron {
  transform: rotate(180deg);
}
</style>
