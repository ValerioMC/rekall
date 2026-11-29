<script setup lang="ts">
import PaneBlock from '@/components/ui/PaneBlock.vue'
import SessionProviderMark from '@/features/claude/components/SessionProviderMark.vue'
import { SESSION_PROVIDERS, SESSION_PROVIDER_LABEL } from '@/features/claude/model/session-provider'
import { consumedOfKind, tokensConsumed, totalConsumed } from '@/features/provider-report/lib/provider-report'
import { CLOSURE_CREDIT_LABEL } from '@/features/provider-report/model/provider-report'
import type { ProviderReportFigures } from '@/features/provider-report/model/provider-report'
import type { TokenTotals } from '@/features/tokens/model/token-usage'
import ProviderReportToken from './ProviderReportToken.vue'

/** One row for each provider a closure can be credited to, with the tokens split by kind. */
defineProps<{ figures: ProviderReportFigures }>()

const kinds: readonly Readonly<{ value: keyof TokenTotals; label: string }>[] = [
  { value: 'input', label: 'Input' }, { value: 'cacheWrite', label: 'Cache write' },
  { value: 'cacheRead', label: 'Cache read' }, { value: 'generated', label: 'Output' }
]
const uncounted = ['BOTH', 'NOT_RECORDED'] as const
</script>

<template>
  <PaneBlock title="By provider">
    <table class="report-table table-fixed" aria-label="Tokens and closures by provider" data-testid="provider-table">
      <thead>
        <tr>
          <th scope="col" class="w-[18%]">Provider</th>
          <th scope="col" class="report-end">Tokens</th>
          <th v-for="kind in kinds" :key="kind.value" scope="col" class="report-end @max-[820px]:hidden">{{ kind.label }}</th>
          <th scope="col" class="report-end w-16">Tasks</th>
          <th scope="col" class="report-end w-16">Steps</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="provider in SESSION_PROVIDERS" :key="provider" :data-credit="provider">
          <th scope="row">
            <span class="flex items-center gap-2"><SessionProviderMark :provider="provider" />{{ SESSION_PROVIDER_LABEL[provider] }}</span>
          </th>
          <td class="report-number"><ProviderReportToken :count="tokensConsumed(figures.tokens[provider])" /></td>
          <td v-for="kind in kinds" :key="kind.value" class="report-number text-text-muted @max-[820px]:hidden">
            <ProviderReportToken :count="figures.tokens[provider][kind.value]" />
          </td>
          <td class="report-number" :class="{ 'text-text-subtle': figures.closures[provider].tasks === 0 }">{{ figures.closures[provider].tasks }}</td>
          <td class="report-number" :class="{ 'text-text-subtle': figures.closures[provider].steps === 0 }">{{ figures.closures[provider].steps }}</td>
        </tr>
        <tr v-for="credit in uncounted" :key="credit" :data-credit="credit">
          <th scope="row">{{ CLOSURE_CREDIT_LABEL[credit] }}</th>
          <td class="report-number text-text-subtle" aria-label="Not applicable">—</td>
          <td v-for="kind in kinds" :key="kind.value" class="report-number text-text-subtle @max-[820px]:hidden" aria-label="Not applicable">—</td>
          <td class="report-number" :class="{ 'text-text-subtle': figures.closures[credit].tasks === 0 }">{{ figures.closures[credit].tasks }}</td>
          <td class="report-number" :class="{ 'text-text-subtle': figures.closures[credit].steps === 0 }">{{ figures.closures[credit].steps }}</td>
        </tr>
      </tbody>
      <tfoot>
        <tr data-credit="TOTAL">
          <th scope="row">Total</th>
          <td class="report-number"><ProviderReportToken :count="totalConsumed(figures.tokens)" /></td>
          <td v-for="kind in kinds" :key="kind.value" class="report-number @max-[820px]:hidden">
            <ProviderReportToken :count="consumedOfKind(figures.tokens, kind.value)" />
          </td>
          <td class="report-number">{{ figures.totalClosed.tasks }}</td>
          <td class="report-number">{{ figures.totalClosed.steps }}</td>
        </tr>
      </tfoot>
    </table>
    <p class="border-t border-border px-3 py-1.5 text-small text-text-subtle">Each closure counts once. Credit comes from the providers with recorded tokens on the task or step.</p>
  </PaneBlock>
</template>
