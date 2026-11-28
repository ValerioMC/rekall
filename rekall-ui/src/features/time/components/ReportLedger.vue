<script setup lang="ts">
import { ref, watch } from 'vue'
import AnchorChip from '@/components/ui/AnchorChip.vue'
import PaneBlock from '@/components/ui/PaneBlock.vue'
import ReportLedgerTask from '@/features/time/components/ReportLedgerTask.vue'
import { identityHue } from '@/common/identity'
import { formatDuration } from '@/common/format/duration'
import { LEDGER_COLUMNS } from '@/features/time/lib/report-ledger-columns'
import type { ReportCompanyRow } from '@/features/time/lib/time-report'
import type { ReportPeriod } from '@/features/time/lib/period'
import type { TaskId } from '@/model/branded'

/** Where the time went, as one table: company, project, task and the steps each task closed. */
const props = defineProps<{
  companies: readonly ReportCompanyRow[]
  period: ReportPeriod
  stepsOpen: boolean
}>()

/** The tasks whose steps are the other way round from what the Steps key asks of all. */
const turned = ref<ReadonlySet<TaskId>>(new Set())

watch(
  () => props.stepsOpen,
  () => (turned.value = new Set())
)

function isOpen(id: TaskId): boolean {
  return turned.value.has(id) ? !props.stepsOpen : props.stepsOpen
}

function toggle(id: TaskId): void {
  const next = new Set(turned.value)
  if (!next.delete(id)) next.add(id)
  turned.value = next
}

function peakOf(company: ReportCompanyRow): number {
  return Math.max(1, ...company.projects.flatMap((project) => project.tasks.flatMap((task) => [...task.perDaySeconds])))
}
</script>

<template>
  <PaneBlock>
    <div class="min-h-8 border-b border-border text-caption text-text-subtle" :class="LEDGER_COLUMNS">
      <span class="justify-self-end">Steps</span>
      <span>Task</span>
      <span />
      <span class="@max-[820px]:hidden">{{ period === 'week' ? 'Mon to Sun' : 'Days of the month' }}</span>
      <span class="justify-self-end">Time</span>
    </div>
    <section v-for="company in companies" :key="company.companyId" class="last:[&>div:last-child]:border-b-0" data-testid="report-company">
      <header class="min-h-(--spacing-row) border-b border-border bg-surface-raised font-semibold text-text" :class="LEDGER_COLUMNS">
        <span class="size-2 justify-self-center rounded-full" :style="{ background: identityHue(company.companyId).base }" aria-hidden="true" />
        <h2 class="col-span-2 truncate">
          {{ company.name }}
          <span class="font-normal text-text-subtle">{{ Math.round(company.share * 100) }}% of the period</span>
        </h2>
        <span class="@max-[820px]:hidden" />
        <span class="justify-self-end tabular-nums">{{ formatDuration(company.totalSeconds) }}</span>
      </header>
      <div v-for="project in company.projects" :key="project.projectId">
        <div class="min-h-(--spacing-row) border-b border-border text-text-muted" :class="LEDGER_COLUMNS">
          <span />
          <h3 class="col-span-2 flex min-w-0 items-center gap-2">
            <span class="truncate">{{ project.title }}</span>
            <AnchorChip :anchor="`project:${project.label}`" />
          </h3>
          <span class="@max-[820px]:hidden" />
          <span class="justify-self-end tabular-nums">{{ formatDuration(project.totalSeconds) }}</span>
        </div>
        <ReportLedgerTask
          v-for="task in project.tasks"
          :key="task.taskId"
          :task="task"
          :period="period"
          :hue="identityHue(company.companyId).base"
          :peak-seconds="peakOf(company)"
          :open="isOpen(task.taskId)"
          @toggle="toggle(task.taskId)"
        />
      </div>
    </section>
  </PaneBlock>
</template>
