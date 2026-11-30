<script setup lang="ts">
import { computed } from 'vue'
import StatusMixBar, { STATUS_MIX_COLOR } from '@/components/ui/StatusMixBar.vue'
import { TASK_STATUS_LABEL, TASK_STATUS_ORDER } from '@/features/catalog/model/task-status'
import type { Task } from '@/features/catalog/model/catalog'
import type { EpicProgress } from '@/features/catalog/model/epic'

/** How far the epic is: tasks done, the mix of their statuses, the steps behind them, and what waits on you. */
const props = defineProps<{ progress: EpicProgress; children: readonly Task[] }>()

const percent = computed(() => (props.progress.total ? Math.round((props.progress.done / props.progress.total) * 100) : 0))
const isComplete = computed(() => props.progress.total > 0 && props.progress.done === props.progress.total)

const legend = computed(() =>
  TASK_STATUS_ORDER.map((status) => ({ status, count: props.children.filter((task) => task.status === status).length })).filter(
    (entry) => entry.count > 0
  )
)
</script>

<template>
  <section class="shrink-0 px-4 pt-1 pb-4 @min-[36rem]/epic-tasks:px-6" aria-label="Progress" data-testid="epic-progress-panel">
    <p class="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-small text-text-muted tabular-nums">
      <span><strong class="font-semibold text-text">{{ progress.done }} of {{ progress.total }}</strong> tasks done</span>
      <span class="border-l border-border pl-3"><strong class="font-semibold text-text">{{ progress.stepsDone }}/{{ progress.stepCount }}</strong> steps done</span>
      <span v-if="progress.awaitingReview > 0" class="border-l border-border pl-3 font-medium text-accent-strong" data-testid="epic-awaiting-review">
        {{ progress.awaitingReview }} to review
      </span>
    </p>

    <div class="mt-2 flex items-center gap-2">
      <StatusMixBar class="min-w-0 flex-1" :tasks="children" size="md" />
      <span class="font-mono text-caption tabular-nums" :class="isComplete ? 'text-safe' : 'text-text-muted'">{{ percent }}%</span>
    </div>

    <ul v-if="legend.length" class="mt-1 flex flex-wrap gap-x-3.5 gap-y-1" aria-label="Tasks by status">
      <li v-for="entry in legend" :key="entry.status" class="flex items-center gap-1.5 text-caption text-text-muted">
        <span class="size-1.5 rounded-full" :style="{ backgroundColor: STATUS_MIX_COLOR[entry.status] }" aria-hidden="true" />
        {{ TASK_STATUS_LABEL[entry.status] }}
        <span class="font-mono tabular-nums text-text-subtle">{{ entry.count }}</span>
      </li>
    </ul>
  </section>
</template>
