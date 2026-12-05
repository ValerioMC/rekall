<script setup lang="ts">
import { useRouter } from 'vue-router'
import AppEmptyState from '@/components/ui/AppEmptyState.vue'
import PaneBlock from '@/components/ui/PaneBlock.vue'
import SessionProviderMark from '@/features/claude/components/SessionProviderMark.vue'
import { SESSION_PROVIDERS, SESSION_PROVIDER_LABEL } from '@/features/claude/model/session-provider'
import { tokensConsumed } from '@/features/provider-report/lib/provider-report'
import { providerAddressOf } from '@/features/provider-report/lib/provider-selection'
import { CLOSURE_CREDIT_LABEL } from '@/features/provider-report/model/provider-report'
import type { ProviderReportPeriod } from '@/features/provider-report/model/provider-report'
import type { CalendarPeriod } from '@/features/time/lib/period'
import ProviderReportToken from './ProviderReportToken.vue'

/** Every period side by side under all time; picking one opens it. */
const props = defineProps<{ grouping: CalendarPeriod; periods: readonly ProviderReportPeriod[] }>()
const router = useRouter()
const closureColumns = ['BOTH', 'NOT_RECORDED', 'total'] as const
const measures = ['tasks', 'steps'] as const

async function openRow(event: MouseEvent, start: string): Promise<void> {
  if (event.target instanceof Element && event.target.closest('a')) return
  await router.push(providerAddressOf({ grouping: props.grouping, period: start }))
}
</script>

<template>
  <PaneBlock>
    <template #header>
      <h2 id="provider-report-periods" class="text-title font-semibold text-text">By {{ grouping }}</h2>
      <p class="text-small text-text-subtle">Pick one to see its tasks</p>
    </template>
    <div v-if="periods.length" class="overflow-x-auto">
      <table class="report-table" aria-labelledby="provider-report-periods" data-testid="provider-periods">
      <thead>
        <tr>
          <th scope="col" rowspan="2">Period, UTC</th>
          <th v-for="provider in SESSION_PROVIDERS" :key="provider" scope="colgroup" colspan="3" class="report-boundary">
            <span class="inline-flex items-center gap-2"><SessionProviderMark :provider="provider" />{{ SESSION_PROVIDER_LABEL[provider] }}</span>
          </th>
          <th
            v-for="credit in closureColumns"
            :key="credit"
            scope="colgroup"
            colspan="2"
            class="report-boundary"
            :class="credit === 'total' ? 'report-sum' : '@max-[940px]:hidden'"
          >
            {{ credit === 'total' ? 'Total closed' : CLOSURE_CREDIT_LABEL[credit] }}
          </th>
        </tr>
        <tr>
          <template v-for="provider in SESSION_PROVIDERS" :key="provider">
            <th scope="col" class="report-boundary report-end">Tokens</th>
            <th scope="col" class="report-end">Tasks</th>
            <th scope="col" class="report-end">Steps</th>
          </template>
          <template v-for="credit in closureColumns" :key="credit">
            <th
              v-for="measure in measures"
              :key="measure"
              scope="col"
              class="report-end capitalize"
              :class="[measure === 'tasks' && 'report-boundary', credit === 'total' ? 'report-sum' : '@max-[940px]:hidden']"
            >
              {{ measure }}
            </th>
          </template>
        </tr>
      </thead>
      <tbody>
        <tr v-for="period in periods" :key="period.start" class="report-row" :data-period-start="period.start" @click="openRow($event, period.start)">
          <th scope="row">
            <RouterLink class="focus-ring whitespace-nowrap text-text underline-offset-2 hover:underline" :to="providerAddressOf({ grouping, period: period.start })">
              {{ period.label }}
            </RouterLink>
          </th>
          <template v-for="provider in SESSION_PROVIDERS" :key="provider">
            <td class="report-boundary report-number"><ProviderReportToken :count="tokensConsumed(period.tokens[provider])" /></td>
            <td class="report-number" :class="{ 'text-text-subtle': period.closures[provider].tasks === 0 }">{{ period.closures[provider].tasks }}</td>
            <td class="report-number" :class="{ 'text-text-subtle': period.closures[provider].steps === 0 }">{{ period.closures[provider].steps }}</td>
          </template>
          <template v-for="credit in closureColumns" :key="credit">
            <td
              v-for="measure in measures"
              :key="measure"
              class="report-number"
              :class="[
                measure === 'tasks' && 'report-boundary',
                credit === 'total' ? 'report-sum' : '@max-[940px]:hidden',
                (credit === 'total' ? period.totalClosed : period.closures[credit])[measure] === 0 && 'text-text-subtle'
              ]"
            >
              {{ (credit === 'total' ? period.totalClosed : period.closures[credit])[measure] }}
            </td>
          </template>
        </tr>
      </tbody>
      </table>
    </div>
    <AppEmptyState
      v-else
      class="m-4"
      title="No periods recorded yet"
      description="Token use and closed work appear here once a session runs."
      data-testid="provider-periods-empty"
    />
  </PaneBlock>
</template>
