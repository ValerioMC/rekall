<script setup lang="ts">
import { computed } from 'vue'
import type { TaskStep } from '@/features/steps/model/task-step'

/**
 * One place the work goes or came from: a step to pick on the canvas, with the outcome that
 * leads there and whether the work actually took it.
 */
const props = defineProps<{
  step: TaskStep
  outcome?: string
  tag?: 'Taken' | 'Alternative' | null
}>()

const emit = defineEmits<{ select: [] }>()

const label = computed(() =>
  [props.outcome, props.tag, `step ${props.step.position + 1}`, props.step.title].filter(Boolean).join(', ')
)
</script>

<template>
  <button
    type="button"
    class="focus-ring group flex w-full cursor-pointer items-start gap-3 rounded-key px-2 py-2 text-left transition-colors hover:bg-surface-raised"
    :aria-label="label"
    data-testid="flow-destination"
    :data-taken="tag === 'Taken' ? 'true' : undefined"
    @click="emit('select')"
  >
    <span
      class="mt-0.5 shrink-0 rounded-control border px-1.5 font-mono text-micro tabular-nums"
      :class="tag === 'Taken' ? 'border-accent text-accent' : 'border-border text-text-subtle'"
      aria-hidden="true"
      >{{ String(step.position + 1).padStart(2, '0') }}</span
    >
    <span class="min-w-0 flex-1" aria-hidden="true">
      <span v-if="outcome" class="mb-0.5 flex items-baseline gap-2">
        <code class="font-mono text-caption" :class="tag === 'Taken' ? 'text-accent' : 'text-text-muted'">{{ outcome }}</code>
        <span v-if="tag" class="text-micro text-text-subtle">{{ tag }}</span>
      </span>
      <span
        class="block text-body leading-snug"
        :class="tag === 'Alternative' ? 'text-text-muted' : 'font-semibold text-text'"
        >{{ step.title }}</span
      >
    </span>
    <span class="mt-0.5 shrink-0 text-text-subtle transition-colors group-hover:text-text" aria-hidden="true">›</span>
  </button>
</template>
