<script setup lang="ts">
import { computed } from 'vue'
import CalendarDayCell from '@/features/time/components/CalendarDayCell.vue'
import { formatDuration } from '@/common/format/duration'
import { totalSeconds } from '@/features/time/lib/day-shares'
import { dateKey, isSameDay, isSameMonth, monthGridDays, weekdayLabels } from '@/features/time/lib/month-grid'
import type { DaySummaryRow } from '@/features/time/lib/day-summary'

/** A month as a grid of days, with a narrow column that totals the week each row ends. */
const props = defineProps<{
  date: Date
  today: Date
  summaries: ReadonlyMap<string, readonly DaySummaryRow[]>
  hueOf: (row: DaySummaryRow) => string
}>()

defineEmits<{ open: [date: Date] }>()

const weeks = computed(() => {
  const year = props.date.getFullYear()
  const month = props.date.getMonth()
  const days = monthGridDays(year, month).map((date) => ({
    date,
    key: dateKey(date),
    inMonth: isSameMonth(date, year, month),
    isToday: isSameDay(date, props.today),
    rows: props.summaries.get(dateKey(date)) ?? []
  }))
  return Array.from({ length: days.length / 7 }, (_, index) => {
    const week = days.slice(index * 7, index * 7 + 7)
    return { key: week[0]!.key, days: week, seconds: week.reduce((sum, day) => sum + totalSeconds(day.rows), 0) }
  })
})

const WEEKDAY_LABELS = weekdayLabels()
</script>

<template>
  <div class="grid grid-cols-[repeat(7,minmax(0,1fr))_68px] overflow-hidden rounded-card border-l border-t border-border" data-testid="month-calendar">
    <span v-for="label in WEEKDAY_LABELS" :key="label" class="border-b border-r border-border bg-surface px-2 py-1.5 text-caption text-text-subtle">
      {{ label }}
    </span>
    <span class="border-b border-r border-border bg-surface px-2 py-1.5 text-right text-caption text-text-subtle">Week</span>
    <template v-for="week in weeks" :key="week.key">
      <CalendarDayCell
        v-for="day in week.days"
        :key="day.key"
        :date="day.date"
        :in-month="day.inMonth"
        :is-today="day.isToday"
        :rows="day.rows"
        :hue-of="hueOf"
        @open="$emit('open', day.date)"
      />
      <span class="border-b border-r border-border px-2 py-1.5 text-right font-mono text-caption tabular-nums text-text-muted" data-testid="calendar-week-total">
        {{ week.seconds ? formatDuration(week.seconds) : '–' }}
      </span>
    </template>
  </div>
</template>
