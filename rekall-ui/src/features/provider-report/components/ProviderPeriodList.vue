<script setup lang="ts">
import TreeNode from '@/components/ui/TreeNode.vue'
import { totalConsumed } from '@/features/provider-report/lib/provider-report'
import { providerAddressOf } from '@/features/provider-report/lib/provider-selection'
import type { ProviderReportFigures, ProviderReportPeriod } from '@/features/provider-report/model/provider-report'
import type { CalendarPeriod } from '@/features/time/lib/period'
import ProviderReportToken from './ProviderReportToken.vue'

/** The stretches the provider figures can cover: all time and each period, each with its tokens. */
defineProps<{
  grouping: CalendarPeriod
  periods: readonly ProviderReportPeriod[]
  overall: ProviderReportFigures
  selectedStart?: string
}>()
</script>

<template>
  <TreeNode :to="providerAddressOf({ grouping, period: null })" :selected="!selectedStart" data-testid="provider-all-time">
    <span class="flex-1 truncate">All time</span>
    <ProviderReportToken class="font-mono text-caption text-text-subtle" :count="totalConsumed(overall.tokens)" />
  </TreeNode>
  <h2 class="px-2.5 pb-1 pt-2.5 text-caption font-medium text-text-subtle">Periods, UTC</h2>
  <Transition name="route-pane" @leave="(_element, done) => done()">
    <div :key="grouping" class="flex flex-col gap-0.5">
      <TreeNode
        v-for="period in periods"
        :key="period.start"
        :to="providerAddressOf({ grouping, period: period.start })"
        :selected="selectedStart === period.start"
        :data-period-start="period.start"
        data-testid="provider-period"
      >
        <span class="min-w-0 flex-1 truncate">{{ period.label }}</span>
        <ProviderReportToken class="font-mono text-caption text-text-subtle" :count="totalConsumed(period.tokens)" />
      </TreeNode>
    </div>
  </Transition>
</template>
