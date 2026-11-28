<script setup lang="ts">
import { APP_LOCALE } from '@/common/format/app-locale'
import { computed } from 'vue'
import { formatDuration } from '@/common/format/duration'
import { totalSeconds } from '@/features/time/lib/day-shares'
import type { DaySummaryRow } from '@/features/time/lib/day-summary'

/** One day of the month grid: its total and its longest tasks, each dotted with its company's colour. */
const props = defineProps<{
  date: Date
  inMonth: boolean
  isToday: boolean
  rows: readonly DaySummaryRow[]
  hueOf: (row: DaySummaryRow) => string
}>()

defineEmits<{ open: [] }>()

const VISIBLE = 3

const visibleRows = computed(() => props.rows.slice(0, VISIBLE))
const overflow = computed(() => Math.max(0, props.rows.length - VISIBLE))
const dayTotal = computed(() => totalSeconds(props.rows))
const label = computed(() => {
  const day = props.date.toLocaleDateString(APP_LOCALE, { weekday: 'long', day: 'numeric', month: 'long' })
  return dayTotal.value ? `${day}, ${formatDuration(dayTotal.value)} tracked` : `${day}, nothing tracked`
})
</script>

<template>
  <button
    type="button"
    class="focus-ring flex min-h-[108px] min-w-0 flex-col items-stretch gap-[3px] border-b border-r border-border px-2 py-1.5 text-left -outline-offset-2 transition-colors duration-(--motion-quick) hover:bg-surface-raised"
    :class="[inMonth ? 'bg-surface' : 'bg-canvas text-text-subtle', isToday && 'ring-1 ring-inset ring-accent']"
    :aria-label="label"
    :aria-current="isToday ? 'date' : undefined"
    data-testid="calendar-day-cell"
    @click="$emit('open')"
  >
    <span class="flex items-center gap-2">
      <b class="flex-1 font-semibold" :class="inMonth ? 'text-text' : 'text-text-subtle'">{{ date.getDate() }}</b>
      <span v-if="dayTotal" class="font-mono text-caption tabular-nums text-text-muted">{{ formatDuration(dayTotal) }}</span>
    </span>
    <span v-for="row in visibleRows" :key="row.taskId" class="flex min-w-0 items-center gap-1.5 text-caption text-text-muted">
      <span class="size-1.5 shrink-0 rounded-full" :class="row.isRunning && 'animate-pulse'" :style="{ background: hueOf(row) }" aria-hidden="true" />
      <span class="min-w-0 flex-1 truncate" :class="row.isRunning && 'text-session-strong'">{{ row.taskTitle }}</span>
      <span class="shrink-0 font-mono text-micro tabular-nums @max-[1060px]:hidden">{{ formatDuration(row.totalSeconds) }}</span>
    </span>
    <span v-if="overflow > 0" class="text-caption text-text-subtle">+{{ overflow }} more</span>
  </button>
</template>
