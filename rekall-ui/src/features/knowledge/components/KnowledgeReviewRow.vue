<script setup lang="ts">
import { relativeTime } from '@/common/format/relative-time'
import KnowledgeGlyph from '@/features/knowledge/components/KnowledgeGlyph.vue'
import TaskCodeChip from '@/features/knowledge/components/TaskCodeChip.vue'
import { verbOf } from '@/features/knowledge/lib/change-words'
import type { PendingChange } from '@/features/knowledge/model/change'

defineProps<{ change: PendingChange }>()
</script>

<template>
  <li class="change-row review-columns min-h-10 py-1.5 text-small hover:bg-surface-raised" data-testid="review-knowledge-change">
    <span class="gutter grid place-items-center text-text-muted">
      <KnowledgeGlyph :shape="change.subject" class="size-3.5" />
    </span>
    <span class="verb whitespace-nowrap text-text-muted">{{ verbOf(change) }}</span>
    <span class="title min-w-0 truncate font-medium text-text">{{ change.title }}</span>
    <span class="why min-w-0 truncate text-text-muted" :title="change.reason" data-testid="review-knowledge-reason">{{ change.reason }}</span>
    <span class="from flex min-w-0 flex-col items-start gap-1">
      <TaskCodeChip v-for="code in change.sourceTaskCodes" :key="code" :code="code" />
    </span>
    <span class="age flex flex-wrap items-center justify-end gap-x-2.5 text-caption tabular-nums text-text-subtle">
      <span v-if="change.stale" class="font-medium text-warn">Out of date</span>
      <span v-if="change.runId" class="font-medium text-session-strong">Restructure</span>
      <span class="whitespace-nowrap">{{ relativeTime(change.updatedAt) }}</span>
    </span>
  </li>
</template>

<style scoped>
.change-row { grid-template-areas: 'gutter verb title why from age'; }
.gutter { grid-area: gutter; }
.verb { grid-area: verb; }
.title { grid-area: title; }
.why { grid-area: why; }
.from { grid-area: from; }
.age { grid-area: age; }

@container (max-width: 64rem) {
  .change-row { grid-template-areas: 'gutter verb title from age' '. . why from age'; }
}

@container (max-width: 39rem) {
  .change-row { grid-template-areas: 'gutter verb age' '. title title' '. why why' '. from from'; row-gap: 4px; }
}
</style>
