<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppEmptyState from '@/components/ui/AppEmptyState.vue'
import FigureStrip, { type Figure } from '@/components/ui/FigureStrip.vue'
import PaneBlock from '@/components/ui/PaneBlock.vue'
import PaneHeadline from '@/components/ui/PaneHeadline.vue'
import SegmentedControl, { type SegmentOption } from '@/components/ui/SegmentedControl.vue'
import TreeShell from '@/components/shell/TreeShell.vue'
import DayPane from '@/features/time/components/DayPane.vue'
import MonthCalendar from '@/features/time/components/MonthCalendar.vue'
import ReportLedger from '@/features/time/components/ReportLedger.vue'
import ReportRidge from '@/features/time/components/ReportRidge.vue'
import CompanyFilterList from '@/features/time/components/tree/CompanyFilterList.vue'
import MonthPicker from '@/features/time/components/tree/MonthPicker.vue'
import TimeSwitch from '@/features/time/components/tree/TimeSwitch.vue'
import { useTimeSelection } from '@/features/time/composables/useTimeSelection'
import { useNow } from '@/composables/useNow'
import { identityHue } from '@/common/identity'
import { formatDuration } from '@/common/format/duration'
import { summarizeByDay, type DaySummaryRow } from '@/features/time/lib/day-summary'
import { dateStepTransition, type DateTransitionName } from '@/features/time/lib/date-transition'
import { dateKey } from '@/features/time/lib/month-grid'
import { shiftAnchor } from '@/features/time/lib/period'
import { buildTimeReport, reportAsMarkdown } from '@/features/time/lib/time-report'
import type { TimeView } from '@/features/time/lib/time-selection'
import { useConsoleStore } from '@/stores/console.store'
import { useToastStore } from '@/stores/toast.store'
import type { CompanyId } from '@/model/branded'

/** Report and calendar as one screen: a month and the companies to count in the tree, the stretch picked there in the pane. */
const store = useConsoleStore()
const toast = useToastStore()
const now = useNow(30_000)
const { selection, range, showView, showWeekOf, showMonth, showDay, shiftMonth } = useTimeSelection()

const VIEW_OPTIONS: readonly SegmentOption<TimeView>[] = [
  { value: 'report', label: 'Report' },
  { value: 'calendar', label: 'Calendar' }
]

const excluded = ref<ReadonlySet<CompanyId>>(new Set())
const showSteps = ref(true)

const today = computed(() => new Date(now.value))
const report = computed(() =>
  buildTimeReport(store.timeEntries, store.tasks, store.steps, store.companies, range.value, now.value, excluded.value)
)
const secondsByCompany = computed(() => {
  const whole = buildTimeReport(store.timeEntries, store.tasks, store.steps, store.companies, range.value, now.value)
  return new Map(whole.companies.map((company) => [company.companyId, company.totalSeconds]))
})
const companyIdByName = computed(() => new Map(store.companies.map((company) => [company.name, company.id])))
const countedTasks = computed(() =>
  store.tasks.filter((task) => {
    const company = companyIdByName.value.get(task.companyName)
    return !company || !excluded.value.has(company)
  })
)
const summaries = computed(() => {
  const counted = new Set(countedTasks.value.map((task) => task.id))
  return summarizeByDay(store.timeEntries.filter((entry) => counted.has(entry.taskId)), store.tasks, now.value)
})
const dayRows = computed(() => summaries.value.get(dateKey(selection.value.date)) ?? [])

const daysWorked = computed(() => report.value.days.filter((day) => day.totalSeconds > 0).length)
const figures = computed<Figure[]>(() => [
  { label: 'Tracked', value: formatDuration(report.value.totalSeconds) },
  { label: 'Tasks', value: String(report.value.taskCount) },
  { label: 'Companies', value: String(report.value.companies.length) },
  { label: 'Days worked', value: String(daysWorked.value) },
  { label: 'Busiest day', value: formatDuration(report.value.busiestDay?.totalSeconds ?? 0) }
])
const nothingCounted = computed(() => report.value.companies.length === 0)
const dayKey = computed(() => dateKey(selection.value.date))
const bodyKey = computed(() => {
  if (store.isLoading) return 'loading'
  if (selection.value.view === 'calendar') {
    return `calendar:${selection.value.date.getFullYear()}-${selection.value.date.getMonth()}`
  }
  return `report:${range.value.period}:${dateKey(range.value.start)}`
})

const dayTransition = ref<DateTransitionName>('route-pane')
const periodTransition = ref<DateTransitionName>('route-pane')

watch(
  () => ({
    span: selection.value.span,
    view: selection.value.view,
    period: range.value.period,
    start: range.value.start,
    date: selection.value.date
  }),
  (next, previous) => {
    if (!previous) return
    if (next.span === 'day' && previous.span === 'day') {
      dayTransition.value = dateStepTransition('day', previous.date, next.date)
      return
    }
    dayTransition.value = 'route-pane'
    if (next.span !== 'day' && previous.span !== 'day' && next.view === previous.view) {
      if (next.view === 'calendar') {
        periodTransition.value = dateStepTransition('month', previous.date, next.date)
        return
      }
      if (next.period === previous.period) {
        periodTransition.value = dateStepTransition(next.period, previous.start, next.start)
        return
      }
    }
    periodTransition.value = 'route-pane'
  },
  { flush: 'sync' }
)

function hueOf(row: DaySummaryRow): string {
  const company = row.companyName ? companyIdByName.value.get(row.companyName) : undefined
  return identityHue(company ?? row.taskId).base
}

function toggleCompany(id: CompanyId): void {
  const next = new Set(excluded.value)
  if (!next.delete(id)) next.add(id)
  excluded.value = next
}

function shiftDay(delta: number): void {
  showDay(shiftAnchor('day', selection.value.date, delta))
}

async function copyReport(): Promise<void> {
  await navigator.clipboard?.writeText(reportAsMarkdown(report.value, range.value))
  toast.notify('Report copied as markdown.')
}
</script>

<template>
  <TreeShell tree-label="Time">
    <template #tree-top>
      <TimeSwitch />
    </template>
    <template #tree>
      <MonthPicker
        :date="selection.date"
        :range="range"
        :today="today"
        :summaries="summaries"
        @shift="shiftMonth"
        @month="showMonth"
        @week="showWeekOf"
        @day="showDay"
        @today="showWeekOf(today)"
      />
      <CompanyFilterList :companies="store.companies" :excluded="excluded" :seconds="secondsByCompany" @toggle="toggleCompany" />
    </template>

    <Transition name="route-pane" @leave="(_element, done) => done()">
      <div :key="selection.span === 'day' ? 'day' : 'period'" class="pane-page" data-testid="time-pane">
        <DayPane
          v-if="selection.span === 'day'"
          :title="range.label"
          :day-key="dayKey"
          :transition-name="dayTransition"
          :rows="dayRows"
          :hue-of="hueOf"
          @previous="shiftDay(-1)"
          @next="shiftDay(1)"
          @week="showWeekOf(selection.date)"
        />

        <template v-else>
          <PaneHeadline :title="range.label">
            {{ selection.view === 'calendar' ? 'Pick a day to see its tasks' : 'Pick a week, a day or the month on the left' }}
            <template #actions>
              <SegmentedControl :model-value="selection.view" :options="VIEW_OPTIONS" label="View" @update:model-value="showView" />
              <template v-if="selection.view === 'report'">
                <AppButton
                  :variant="showSteps ? 'secondary' : 'ghost'"
                  :aria-pressed="showSteps"
                  data-testid="report-steps-toggle"
                  @click="showSteps = !showSteps"
                >
                  Steps
                </AppButton>
                <AppButton data-testid="report-copy" @click="copyReport">Copy as markdown</AppButton>
              </template>
            </template>
          </PaneHeadline>

          <FigureStrip :figures="figures" />

          <div class="overflow-x-clip">
            <Transition :name="periodTransition" @leave="(_element, done) => done()">
              <div :key="bodyKey" class="flex flex-col gap-5" data-testid="time-report-body">
                <PaneBlock v-if="store.isLoading">
                  <div class="flex flex-col gap-2 p-3" role="status" aria-busy="true" aria-label="Loading time entries" data-testid="time-loading">
                    <span class="sr-only">Loading time entries…</span>
                    <div v-for="row in 8" :key="row" class="skeleton h-9 rounded-control" aria-hidden="true" />
                  </div>
                </PaneBlock>

                <MonthCalendar
                  v-else-if="selection.view === 'calendar'"
                  :date="selection.date"
                  :today="today"
                  :summaries="summaries"
                  :hue-of="hueOf"
                  @open="showDay"
                />

                <Transition v-else name="fade-quick" @leave="(_element, done) => done()">
                  <PaneBlock v-if="nothingCounted" key="empty">
                    <AppEmptyState
                      class="m-4"
                      title="Nothing tracked in this period"
                      description="Start a timer on a task and the hours land here, or tick a company in the list."
                      data-testid="time-empty"
                    />
                  </PaneBlock>

                  <div v-else key="ledger" class="flex flex-col gap-5">
                    <PaneBlock>
                      <ReportRidge :days="report.days" :period="range.period" @open="showDay" />
                    </PaneBlock>
                    <ReportLedger :companies="report.companies" :period="range.period" :steps-open="showSteps" />
                  </div>
                </Transition>
              </div>
            </Transition>
          </div>
        </template>
      </div>
    </Transition>
  </TreeShell>
</template>
