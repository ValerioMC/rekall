<script setup lang="ts">
import { computed } from 'vue'
import type { TaskStepState } from '@/features/steps/model/task-step'

/** The plan as one segment per step: accepted, claimed and running read apart from the open ones. */
const props = defineProps<{ steps: readonly TaskStepState[] }>()

const label = computed(() => {
  const done = props.steps.filter((state) => state === 'DONE').length
  return `${done} of ${props.steps.length} steps accepted`
})
</script>

<template>
  <span class="flex h-1 w-9 shrink-0 gap-0.5" role="img" :aria-label="label" data-testid="status-tube">
    <i
      v-for="(state, place) in steps"
      :key="place"
      class="h-full min-w-0 flex-1 rounded-key"
      :class="{
        'bg-safe': state === 'DONE',
        'ledger-claimed': state === 'CLAIMED',
        'bg-session': state === 'RUNNING',
        'bg-border': state === 'OPEN'
      }"
      :data-state="state"
    />
  </span>
</template>
