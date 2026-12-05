<script setup lang="ts">
import { useRouter } from 'vue-router'
import CopyAnchorButton from '@/components/console/CopyAnchorButton.vue'
import AppEmptyState from '@/components/ui/AppEmptyState.vue'
import PaneBlock from '@/components/ui/PaneBlock.vue'
import SessionProviderMark from '@/features/claude/components/SessionProviderMark.vue'
import { SESSION_PROVIDER_LABEL } from '@/features/claude/model/session-provider'
import { reportCloseDate, tokensConsumed } from '@/features/provider-report/lib/provider-report'
import type { ProviderReportPeriod } from '@/features/provider-report/model/provider-report'
import type { TaskId } from '@/model/branded'
import ProviderReportToken from './ProviderReportToken.vue'

defineProps<{ period: ProviderReportPeriod }>()
const router = useRouter()

async function openRow(event: MouseEvent, id: TaskId): Promise<void> {
  if (event.target instanceof Element && event.target.closest('a, button')) return
  await router.push({ name: 'task', params: { id, tab: 'description' } })
}
</script>

<template>
  <PaneBlock>
    <template #header>
      <h2 id="provider-report-tasks" class="text-title font-semibold text-text">Tasks</h2>
      <p class="text-small text-text-subtle">{{ period.tasks.length }} with activity</p>
    </template>
    <table v-if="period.tasks.length" class="report-table table-fixed" aria-labelledby="provider-report-tasks" data-testid="provider-tasks">
      <thead>
        <tr>
          <th scope="col" class="w-24">Code</th>
          <th scope="col">Task</th>
          <th scope="col" class="w-32">Project</th>
          <th scope="col" class="w-28 @max-[940px]:hidden">Closed date</th>
          <th scope="col" class="w-32">Provider</th>
          <th scope="col" class="report-end w-16">Steps</th>
          <th scope="col" class="report-end w-24">Period</th>
          <th scope="col" class="report-end w-24 @max-[940px]:hidden">All time</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in period.tasks" :key="row.task.id" class="report-row" :data-task-code="row.task.code" @click="openRow($event, row.task.id)">
          <td>
            <span class="flex items-center gap-1 whitespace-nowrap font-mono text-caption text-anchor">
              {{ row.task.code }}<CopyAnchorButton :anchor="row.task.anchor" class="!size-5" />
            </span>
          </td>
          <th scope="row" class="!font-semibold">
            <RouterLink class="focus-ring text-text underline-offset-2 hover:underline" :to="{ name: 'task', params: { id: row.task.id, tab: 'description' } }">{{ row.task.title }}</RouterLink>
          </th>
          <td class="text-small text-text-muted">
            <span v-if="row.task.companyName" class="block truncate text-caption text-text-subtle">{{ row.task.companyName }}</span>
            <span class="block truncate">{{ row.task.projectTitle }}</span>
          </td>
          <td class="whitespace-nowrap text-small text-text-muted @max-[940px]:hidden">
            <time v-if="row.closedAt" class="text-safe" :datetime="row.closedAt">{{ reportCloseDate(row.closedAt) }}</time>
            <span v-else-if="row.task.status === 'DONE'">Date not recorded</span>
            <span v-else>Still open</span>
          </td>
          <td class="text-small text-text-muted">
            <div v-if="row.providers.length" class="flex flex-col gap-1">
              <span v-for="provider in row.providers" :key="provider" class="inline-flex items-center gap-1.5 whitespace-nowrap"><SessionProviderMark :provider="provider" :size="12" />{{ SESSION_PROVIDER_LABEL[provider] }}</span>
            </div>
            <span v-else>Not recorded</span>
          </td>
          <td class="report-number" :class="{ 'text-text-subtle': row.stepsClosed === 0 }">{{ row.stepsClosed }}</td>
          <td class="report-number">
            <div v-if="row.providers.length" class="flex flex-col gap-1 font-medium">
              <ProviderReportToken v-for="provider in row.providers" :key="provider" :count="tokensConsumed(row.periodTokens[provider])" />
            </div>
            <ProviderReportToken v-else :count="0" />
          </td>
          <td class="report-number text-text-muted @max-[940px]:hidden">
            <div v-if="row.providers.length" class="flex flex-col gap-1">
              <ProviderReportToken v-for="provider in row.providers" :key="provider" :count="tokensConsumed(row.lifetimeTokens[provider])" />
            </div>
            <ProviderReportToken v-else :count="0" />
          </td>
        </tr>
      </tbody>
    </table>
    <AppEmptyState
      v-else
      class="m-4"
      :title="period.totalClosed.steps ? 'No tasks to list in this period' : 'No activity in this period'"
      description="Choose another period to see its tasks."
      data-testid="provider-empty"
    />
  </PaneBlock>
</template>
