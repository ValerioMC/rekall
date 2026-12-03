<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import { APP_LOCALE, formatDate } from '@/common/format/app-locale'
import { formatDuration } from '@/common/format/duration'
import { dateStepTransition, type DateTransitionName } from '@/features/time/lib/date-transition'
import { totalSeconds } from '@/features/time/lib/day-shares'
import { capitalised, dateKey, isSameDay, isSameMonth, monthGridDays, weekNumber, weekdayLabels } from '@/features/time/lib/month-grid'
import { isWithin, type PeriodRange } from '@/features/time/lib/period'
import type { DaySummaryRow } from '@/features/time/lib/day-summary'

/** A month in the tree: its name, week numbers and days each pick the stretch the pane shows; a bar under a day says time was tracked. */
const props = defineProps<{
  date: Date
  range: PeriodRange
  today: Date
  summaries: ReadonlyMap<string, readonly DaySummaryRow[]>
}>()

const emit = defineEmits<{ shift: [delta: number]; month: []; week: [date: Date]; day: [date: Date]; today: [] }>()

const FULL_BAR_SECONDS = 36_000

const monthKey = computed(() => `${props.date.getFullYear()}-${props.date.getMonth()}`)
const monthTransition = ref<DateTransitionName>('route-pane')

watch(
  () => props.date,
  (next, previous) => {
    if (!previous) return
    monthTransition.value = dateStepTransition('month', previous, next)
  },
  { flush: 'sync' }
)

const monthName = computed(() =>
  capitalised(props.date.toLocaleDateString(APP_LOCALE, { month: 'long', year: 'numeric' }))
)
const weeks = computed(() => {
  const days = monthGridDays(props.date.getFullYear(), props.date.getMonth())
  return Array.from({ length: days.length / 7 }, (_, index) => {
    const week = days.slice(index * 7, index * 7 + 7)
    const first = week[0]!
    return {
      key: dateKey(first),
      first,
      number: weekNumber(first),
      selected: props.range.period === 'week' && isWithin(props.range, first),
      days: week.map(dayOf)
    }
  })
})

function dayOf(date: Date) {
  const seconds = totalSeconds(props.summaries.get(dateKey(date)) ?? [])
  return {
    date,
    key: dateKey(date),
    outside: !isSameMonth(date, props.date.getFullYear(), props.date.getMonth()),
    today: isSameDay(date, props.today),
    selected: props.range.period === 'day' && isSameDay(date, props.range.start),
    title: `${formatDate(date)} · ${formatDuration(seconds)}`,
    strength: seconds ? Math.min(1, 0.3 + seconds / FULL_BAR_SECONDS) : 0
  }
}

const WEEKDAYS = weekdayLabels().map((label) => label.slice(0, 2))
</script>

<template>
  <div class="flex items-center gap-1 pb-2">
    <AppButton variant="ghost" size="icon" class="size-7!" aria-label="Previous month" data-testid="month-prev" @click="emit('shift', -1)">
      <svg class="size-3.5" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m10 4-4 4 4 4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" /></svg>
    </AppButton>
    <AppButton
      :variant="range.period === 'month' ? 'secondary' : 'ghost'"
      size="sm"
      class="flex-1"
      title="Show the whole month"
      :aria-pressed="range.period === 'month'"
      data-testid="month-name"
      @click="emit('month')"
    >
      {{ monthName }}
    </AppButton>
    <AppButton variant="ghost" size="icon" class="size-7!" aria-label="Next month" data-testid="month-next" @click="emit('shift', 1)">
      <svg class="size-3.5" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m6 4 4 4-4 4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" /></svg>
    </AppButton>
    <AppButton size="sm" data-testid="month-today" @click="emit('today')">Today</AppButton>
  </div>

  <div class="grid grid-cols-[28px_repeat(7,minmax(0,1fr))] gap-0.5" aria-hidden="true">
    <span class="py-1 text-center text-micro text-text-subtle">Wk</span>
    <span v-for="label in WEEKDAYS" :key="label" class="py-1 text-center text-micro text-text-subtle">{{ label }}</span>
  </div>
  <div class="overflow-x-clip">
    <Transition :name="monthTransition" @leave="(_element, done) => done()">
      <div :key="monthKey" data-testid="month-grid">
        <div
          v-for="week in weeks"
          :key="week.key"
          class="grid grid-cols-[28px_repeat(7,minmax(0,1fr))] gap-0.5 rounded-control transition-colors duration-(--motion-quick)"
          :class="week.selected && 'bg-surface-raised'"
        >
          <button
            type="button"
            class="focus-ring h-[34px] rounded-key font-mono text-micro text-text-subtle transition-colors duration-(--motion-quick) hover:bg-surface-hover hover:text-text"
            :aria-label="`Week ${week.number}`"
            :aria-pressed="week.selected"
            data-testid="month-week"
            @click="emit('week', week.first)"
          >
            {{ week.number }}
          </button>
          <button
            v-for="day in week.days"
            :key="day.key"
            type="button"
            class="focus-ring flex h-[34px] flex-col items-center justify-center gap-[3px] rounded-key text-caption tabular-nums transition-colors duration-(--motion-quick) hover:bg-surface-hover"
            :class="[
              day.outside ? 'text-text-subtle' : 'text-text',
              day.today && 'ring-1 ring-inset ring-accent',
              day.selected && 'bg-surface-hover ring-1 ring-inset ring-border-strong'
            ]"
            :title="day.title"
            :aria-label="day.title"
            :aria-current="day.today ? 'date' : undefined"
            :aria-pressed="day.selected"
            :data-testid="`month-day-${day.key}`"
            @click="emit('day', day.date)"
          >
            {{ day.date.getDate() }}
            <span class="h-[3px] w-[18px] rounded-full bg-session" :style="{ opacity: day.strength }" aria-hidden="true" />
          </button>
        </div>
      </div>
    </Transition>
  </div>
</template>
