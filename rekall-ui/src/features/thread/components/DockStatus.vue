<script setup lang="ts">
import { computed, ref } from 'vue'
import SessionProviderMark from '@/features/claude/components/SessionProviderMark.vue'
import { SESSION_PROVIDER_LABEL } from '@/features/claude/model/session-provider'
import type { TaskStatus } from '../lib/status-of-task'
import { actionWord, countWord, segmentLabel } from '../lib/status-words'
import StatusWord from './StatusWord.vue'
import StatusDot from './StatusDot.vue'
import StatusTube from './StatusTube.vue'

/**
 * One live session as a piece of the dock bar: mark, task code, state word, plan tube and step
 * count. Every piece has the bar's height; only the first draws the amber key, in place of its
 * state word. Below 56rem the tube leaves.
 */
const props = defineProps<{ status: TaskStatus; first: boolean; open: boolean; controls: string; measuring?: boolean }>()

const emit = defineEmits<{ press: [fromKeyboard: boolean] }>()

const label = computed(() => segmentLabel(props.status))
const count = computed(() => countWord(props.status))
const providerName = computed(() => SESSION_PROVIDER_LABEL[props.status.session.provider])
const openLabel = computed(() => (props.controls === 'dock-panel-peek' ? `Open the live status of ${label.value}` : `All sessions: ${label.value}`))
const keyAction = computed(() => (props.first ? props.status.action : null))
const rootTestId = computed(() => (props.first ? 'dock-status' : 'dock-status-next'))
const toggleTestId = computed(() => (props.first ? 'terminal-dock-toggle' : 'dock-status-next-toggle'))

function testId(name: string): string | undefined {
  return props.measuring ? undefined : name
}

const main = ref<HTMLButtonElement | null>(null)
const key = ref<HTMLButtonElement | null>(null)

function focusWhatWaits(): void {
  const target = key.value ?? main.value
  target?.focus()
}

function focusCapsule(): void {
  main.value?.focus()
}

function press(event: MouseEvent): void {
  emit('press', event.detail === 0)
}

defineExpose({ focusWhatWaits, focusCapsule })
</script>

<template>
  <div
    class="status-arrive dock-segment dock-segment-neutral min-w-0 shrink-0"
    role="group"
    aria-label="Live status"
    :data-testid="testId(rootTestId)"
    :data-state="status.state"
  >
    <button
      ref="main"
      type="button"
      class="absolute inset-0 outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--dock-tint)]"
      :aria-expanded="open"
      :aria-controls="controls"
      :aria-label="openLabel"
      :title="label"
      :data-testid="testId(toggleTestId)"
      @click="press"
    />
    <span class="relative grid size-5 shrink-0 place-items-center" aria-hidden="true">
      <SessionProviderMark :provider="status.session.provider" :size="16" />
      <StatusDot :state="status.state" class="absolute -right-1 -bottom-1" />
      <span class="sr-only">{{ providerName }}</span>
    </span>
    <span class="font-mono text-caption text-text-subtle" aria-hidden="true" :data-testid="testId('dock-status-code')">{{ status.code }}</span>
    <button
      v-if="keyAction"
      ref="key"
      type="button"
      class="key-gold focus-ring relative inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-caption font-semibold"
      :data-testid="testId('dock-status-key')"
      @click="press"
    >
      {{ actionWord(keyAction) }}
    </button>
    <StatusWord v-else :status="status" short aria-hidden="true" :data-testid="testId('dock-status-state')" />
    <StatusTube v-if="status.stepStates.length" :steps="status.stepStates" class="@max-[56rem]:hidden" />
    <span v-if="count" class="font-mono text-caption text-text-subtle" aria-hidden="true" :data-testid="testId('dock-status-place')">{{ count }}</span>
  </div>
</template>
