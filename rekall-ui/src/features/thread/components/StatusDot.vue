<script setup lang="ts">
import type { StatusState } from '../lib/status-of-task'

/** The state as a dot on the provider's mark; only a working session breathes, and it rests solid under Reduced motion. */
defineProps<{ state: StatusState }>()

const TONE: Readonly<Record<StatusState, string>> = {
  working: 'bg-session status-breathe',
  waiting: 'bg-accent',
  review: 'bg-session',
  stuck: 'bg-warn',
  idle: 'bg-text-subtle',
  ended: 'bg-danger'
}
</script>

<template>
  <span
    class="size-2.5 rounded-full border-2 border-surface transition-colors duration-(--motion-quick)"
    :class="TONE[state]"
    aria-hidden="true"
    data-testid="status-dot"
    :data-state="state"
  />
</template>
