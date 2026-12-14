<script setup lang="ts">
import type { TaskStatus } from '../lib/status-of-task'
import { shortStateWord, stateWord } from '../lib/status-words'

/** The state in one word, in the colour that says whether it asks something of the person. `short` is the dock row's word. */
defineProps<{ status: TaskStatus; short?: boolean }>()
</script>

<template>
  <span class="status-word font-semibold" :data-state="status.state">{{ short ? shortStateWord(status) : stateWord(status) }}</span>
</template>

<style scoped>
.status-word[data-state='working'],
.status-word[data-state='review'] {
  color: var(--color-session);
}

.status-word[data-state='waiting'] {
  color: var(--color-accent-strong);
}

.status-word[data-state='stuck'] {
  color: var(--color-warn);
}

.status-word[data-state='idle'] {
  color: var(--color-text-muted);
}

.status-word[data-state='ended'] {
  color: var(--color-danger);
}
</style>
