<script setup lang="ts">
import { computed } from 'vue'
import SessionProviderMark from '@/features/claude/components/SessionProviderMark.vue'
import type { TaskStatus } from '../lib/status-of-task'
import { placeWord, stateWord } from '../lib/status-words'
import StatusDot from './StatusDot.vue'

/** The next piece of live work, quieter and without a key; it opens the list of every session. */
const props = defineProps<{ status: TaskStatus; others: number; open: boolean; controls: string }>()

const emit = defineEmits<{ press: [fromKeyboard: boolean] }>()

const summary = computed(() =>
  [placeWord(props.status), stateWord(props.status).toLowerCase()].filter((part): part is string => part !== null).join(' · ')
)
</script>

<template>
  <button
    type="button"
    class="status-arrive focus-ring flex h-8 max-w-full items-center gap-2 rounded-full border border-border-strong bg-canvas pr-3 pl-2.5 text-small whitespace-nowrap text-text-muted transition-colors duration-(--motion-quick) hover:bg-surface-raised aria-expanded:bg-surface-raised"
    :aria-expanded="open"
    :aria-controls="controls"
    :aria-label="`All sessions: ${status.code}, ${summary}${others > 0 ? ` and ${others} more` : ''}`"
    data-testid="dock-status-more"
    @click="emit('press', $event.detail === 0)"
  >
    <span class="relative grid size-5 shrink-0 place-items-center">
      <SessionProviderMark :provider="status.session.provider" :size="12" />
      <StatusDot :state="status.state" class="absolute -right-1 -bottom-1 size-2" />
    </span>
    <span class="font-mono text-caption text-text-subtle">{{ status.code }}</span>
    <span class="truncate">{{ summary }}</span>
    <span v-if="others > 0" class="font-mono text-caption text-text-subtle" data-testid="dock-status-others">+{{ others }}</span>
  </button>
</template>
