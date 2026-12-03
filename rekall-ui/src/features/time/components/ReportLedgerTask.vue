<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import AnchorChip from '@/components/ui/AnchorChip.vue'
import { formatDuration } from '@/common/format/duration'
import { LEDGER_COLUMNS } from '@/features/time/lib/report-ledger-columns'
import { stepDay, stepTail, type ReportTaskRow } from '@/features/time/lib/time-report'
import type { ReportPeriod } from '@/features/time/lib/period'

/** A task of the report: the steps it closed, its time and its days, and under it those steps when open. */
const props = defineProps<{
  task: ReportTaskRow
  period: ReportPeriod
  hue: string
  /** The task's busiest day across its company, which the strip's strongest cell stands for. */
  peakSeconds: number
  open: boolean
}>()

defineEmits<{ toggle: [] }>()

const hasSteps = computed(() => props.task.closedSteps.length + props.task.openStepCount + props.task.doneElsewhereCount > 0)
const footnote = computed(() => {
  const tail = stepTail(props.task)
  if (props.task.closedSteps.length > 0) return tail
  const nothing = `Nothing closed this ${props.period}`
  return tail ? `${nothing} · ${tail}` : nothing
})

function strength(seconds: number): number {
  return seconds === 0 ? 1 : 0.35 + 0.65 * (seconds / props.peakSeconds)
}
</script>

<template>
  <div data-testid="report-task">
    <div class="relative min-h-(--spacing-row) border-b border-border transition-colors duration-(--motion-quick) hover:bg-surface-raised" :class="LEDGER_COLUMNS">
      <button
        v-if="hasSteps"
        type="button"
        class="focus-ring relative z-10 justify-self-end rounded-key px-1.5 font-mono text-caption tabular-nums transition-colors duration-(--motion-quick) hover:bg-surface-hover"
        :class="task.closedSteps.length ? 'text-text' : 'text-text-subtle'"
        :aria-expanded="open"
        :aria-label="`${task.closedSteps.length} steps closed on ${task.title}`"
        data-testid="report-steps-toggle-task"
        @click="$emit('toggle')"
      >
        {{ task.closedSteps.length }}
      </button>
      <span v-else />
      <span class="flex min-w-0"><AnchorChip class="relative z-10" :anchor="task.anchor" /></span>
      <span class="flex min-w-0 items-center gap-2">
        <RouterLink :to="`/task/${task.taskId}`" class="focus-ring truncate text-text after:absolute after:inset-0">{{ task.title }}</RouterLink>
        <span v-if="task.isRunning" class="shrink-0 text-caption text-session-strong" data-testid="report-running">running</span>
      </span>
      <span class="flex h-3.5 gap-0.5 @max-[820px]:hidden" aria-hidden="true">
        <span
          v-for="(seconds, index) in task.perDaySeconds"
          :key="index"
          class="min-w-0 flex-1 rounded-[1px]"
          :style="{ background: seconds === 0 ? 'var(--color-border)' : hue, opacity: strength(seconds) }"
        />
      </span>
      <span class="justify-self-end tabular-nums text-text">{{ formatDuration(task.totalSeconds) }}</span>
    </div>

    <Transition name="disclosure" @leave="(_element, done) => done()">
      <ul v-if="hasSteps && open" data-testid="report-task-steps">
        <li
          v-for="step in task.closedSteps"
          :key="step.stepId"
          class="min-h-7 border-b border-border text-small text-text-muted"
          :class="LEDGER_COLUMNS"
          data-testid="report-step"
        >
          <span /><span />
          <span class="truncate">{{ step.title }}</span>
          <span class="text-text-subtle @max-[820px]:hidden">{{ stepDay(step.doneAt) }}</span>
          <span />
        </li>
        <li v-if="footnote" class="min-h-7 border-b border-border text-caption text-text-subtle" :class="LEDGER_COLUMNS" data-testid="report-step-footnote">
          <span /><span />
          <span class="truncate">{{ footnote }}</span>
        </li>
      </ul>
    </Transition>
  </div>
</template>
