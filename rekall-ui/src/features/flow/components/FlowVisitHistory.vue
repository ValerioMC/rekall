<script setup lang="ts">
import { computed } from 'vue'
import { relativeTime } from '@/common/format/relative-time'
import { visitHistory, type StepFlow } from '@/features/flow/lib/step-flow'
import type { TaskStep } from '@/features/steps/model/task-step'

/**
 * Every time the work entered the selected step, newest first: where it came from and the route
 * it left by. Folded away on a narrow inspector; its summary line keeps the count and the budget.
 */
const props = defineProps<{
  step: TaskStep
  flow: StepFlow
}>()

const entries = computed(() => visitHistory(props.step, props.flow))
const entered = computed(() => props.step.visits.length)
const spent = computed(() => props.step.maxVisits !== null && entered.value >= props.step.maxVisits)
const budgetWords = computed(() => {
  if (props.step.maxVisits === null) return 'No limit'
  return `${entered.value} of ${props.step.maxVisits} used${spent.value ? ' · limit reached' : ''}`
})
const stepWords = (step: TaskStep | null): string => (step ? `Step ${step.position + 1}` : 'Start')
</script>

<template>
  <details class="group border-t border-border px-4 py-3" :open="entered > 0" data-testid="flow-visits">
    <summary class="focus-ring flex cursor-pointer list-none items-center gap-2 rounded-key text-body">
      <span class="text-text-subtle transition-transform group-open:rotate-90" aria-hidden="true">›</span>
      <h4 class="font-semibold text-text">
        {{ entered === 0 ? 'No visits' : entered === 1 ? '1 visit' : `${entered} visits` }}
      </h4>
      <span class="ml-auto text-caption" :class="spent ? 'text-danger' : 'text-text-subtle'">{{ budgetWords }}</span>
    </summary>
    <ol v-if="entries.length" class="mt-2 space-y-1.5" data-testid="flow-visit-list">
      <li v-for="entry in entries" :key="entry.visit.id" class="flex flex-wrap items-baseline gap-x-2 text-caption">
        <span class="font-mono text-micro tabular-nums text-text-subtle">#{{ entry.visit.ordinal }}</span>
        <span class="text-text-muted">{{ stepWords(entry.cameFrom) }}</span>
        <template v-if="entry.open"><span aria-hidden="true">→</span><span class="text-accent">here now</span></template>
        <template v-else-if="entry.leftBy">
          <span aria-hidden="true">→</span>
          <code class="font-mono text-text-muted">{{ entry.leftBy }}</code>
          <span aria-hidden="true">→</span>
          <span class="text-text-muted">{{ entry.leftFor ? stepWords(entry.leftFor) : 'End' }}</span>
        </template>
        <span v-else class="text-text-subtle">→ left without an outcome</span>
        <span class="ml-auto text-micro text-text-subtle">{{ relativeTime(entry.visit.enteredAt) }}</span>
      </li>
    </ol>
    <p v-else class="mt-2 text-caption text-text-subtle">The work has not reached this step.</p>
  </details>
</template>
