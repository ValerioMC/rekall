<script setup lang="ts">
import { computed } from 'vue'
import TreeShell from '@/components/shell/TreeShell.vue'
import FigureStrip, { type Figure } from '@/components/ui/FigureStrip.vue'
import PaneHeadline from '@/components/ui/PaneHeadline.vue'
import SegmentedControl from '@/components/ui/SegmentedControl.vue'
import { useProviderReport } from '@/features/provider-report/composables/useProviderReport'
import { formatTokenCount, totalConsumed } from '@/features/provider-report/lib/provider-report'
import { PROVIDER_GROUPINGS } from '@/features/provider-report/lib/provider-selection'
import TimeSwitch from '@/features/time/components/tree/TimeSwitch.vue'
import ProviderPeriodList from './ProviderPeriodList.vue'
import ProviderReportByProvider from './ProviderReportByProvider.vue'
import ProviderReportPeriods from './ProviderReportPeriods.vue'
import ProviderReportTasks from './ProviderReportTasks.vue'

/** The Time page looking at providers: all time or one period picked in the tree, its figures in the pane. */
const { selection, report, period, showGrouping } = useProviderReport()

const figures = computed(() => period.value ?? report.value.overall)
const paneKey = computed(() => `${selection.value.grouping}:${period.value?.start ?? 'all'}`)
const strip = computed<Figure[]>(() => [
  { label: 'Tokens', value: formatTokenCount(totalConsumed(figures.value.tokens)) },
  { label: 'Tasks closed', value: String(figures.value.totalClosed.tasks) },
  { label: 'Steps closed', value: String(figures.value.totalClosed.steps) }
])
</script>

<template>
  <TreeShell tree-label="Time">
    <template #tree-top>
      <TimeSwitch />
      <SegmentedControl
        :model-value="selection.grouping"
        :options="PROVIDER_GROUPINGS"
        label="Period grouping"
        class="mt-2.5 w-full! *:flex-1 *:justify-center"
        @update:model-value="showGrouping"
      />
    </template>
    <template #tree>
      <ProviderPeriodList :grouping="selection.grouping" :periods="report.periods" :overall="report.overall" :selected-start="period?.start" />
    </template>

    <Transition name="route-pane" @leave="(_element, done) => done()">
      <div :key="paneKey" class="pane-page" data-testid="provider-pane">
        <PaneHeadline :title="period?.label ?? 'All time'">Tokens and closed work per provider, across all companies and projects</PaneHeadline>
        <FigureStrip :figures="strip" />
        <ProviderReportByProvider :figures="figures" />
        <ProviderReportTasks v-if="period" :period="period" />
        <ProviderReportPeriods v-else :grouping="selection.grouping" :periods="report.periods" />
      </div>
    </Transition>
  </TreeShell>
</template>

<style src="./provider-report.css"></style>
