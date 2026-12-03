<script setup lang="ts">
import { APP_LOCALE } from '@/common/format/app-locale'
import { computed } from 'vue'
import { usePreferencesStore } from '@/features/settings/store/preferences.store'
import { identityHue } from '@/common/identity'
import { formatDuration } from '@/common/format/duration'
import { capitalised } from '@/features/time/lib/month-grid'
import type { ReportDay } from '@/features/time/lib/time-report'
import type { ReportPeriod } from '@/features/time/lib/period'

/** The stretch's days as bars cut by company, against a dashed line at the workday goal. A bar opens its day. */
const props = defineProps<{
  days: readonly ReportDay[]
  period: ReportPeriod
}>()

defineEmits<{ open: [date: Date] }>()

/** The tallest bar, in pixels, and the room the day labels take under it. */
const BAR_HEIGHT = 104
const LABEL_HEIGHT = 26

const preferences = usePreferencesStore()
const goalSeconds = computed(() => preferences.workdayGoalHours * 3600)
const peak = computed(() => Math.max(goalSeconds.value, ...props.days.map((day) => day.totalSeconds)))
const goalLine = computed(() => `${LABEL_HEIGHT + (goalSeconds.value / peak.value) * BAR_HEIGHT}px`)

const columns = computed(() =>
  props.days.map((day) => ({
    day,
    isWeekend: day.date.getDay() === 0 || day.date.getDay() === 6,
    caption:
      props.period === 'week'
        ? `${capitalised(day.date.toLocaleDateString(APP_LOCALE, { weekday: 'short' }))} ${String(day.date.getDate()).padStart(2, '0')}`
        : String(day.date.getDate()),
    label: `${day.date.toLocaleDateString(APP_LOCALE, { weekday: 'long', day: 'numeric', month: 'long' })}: ${formatDuration(day.totalSeconds)}`,
    height: `${(day.totalSeconds / peak.value) * BAR_HEIGHT}px`,
    segments: day.byCompany.map((slice) => ({ companyId: slice.companyId, seconds: slice.seconds, hue: identityHue(slice.companyId).base }))
  }))
)
</script>

<template>
  <div class="relative flex h-[148px] px-4 pb-2 pt-3.5" :class="period === 'month' ? 'gap-0.5' : 'gap-1.5'" data-testid="report-ridge">
    <div class="pointer-events-none absolute inset-x-4 mb-2 border-t border-dashed border-border-strong text-right text-micro text-text-subtle" :style="{ bottom: goalLine }" aria-hidden="true">
      <span class="relative -top-2 bg-surface pl-1.5" data-testid="ridge-goal">{{ preferences.workdayGoalHours }}h goal</span>
    </div>
    <button
      v-for="column in columns"
      :key="column.day.date.toISOString()"
      type="button"
      class="focus-ring relative flex min-w-0 flex-1 flex-col items-center justify-end gap-1 rounded-key transition-[filter] duration-(--motion-quick) hover:brightness-110"
      :aria-label="column.label"
      :title="column.label"
      data-testid="ridge-column"
      @click="$emit('open', column.day.date)"
    >
      <span
        v-if="column.isWeekend"
        class="pointer-events-none absolute inset-0 rounded-t-key"
        style="background-image: repeating-linear-gradient(135deg, transparent 0 5px, color-mix(in srgb, var(--color-border) 40%, transparent) 5px 6px)"
        aria-hidden="true"
      />
      <span class="relative flex w-[min(56px,70%)] flex-col-reverse overflow-hidden rounded-t-key" :style="{ height: column.height }" aria-hidden="true">
        <span v-for="segment in column.segments" :key="segment.companyId" :style="{ flexGrow: segment.seconds, flexBasis: '0%', background: segment.hue }" />
      </span>
      <span class="relative whitespace-nowrap text-micro text-text-subtle" aria-hidden="true">{{ column.caption }}</span>
    </button>
  </div>
</template>
