<script setup lang="ts">
import { RouterLink } from 'vue-router'
import KnowledgeGlyph from '@/features/knowledge/components/KnowledgeGlyph.vue'
import TaskCodeChip from '@/features/knowledge/components/TaskCodeChip.vue'
import type { PendingChange } from '@/features/knowledge/model/change'

/** Says on a page that a change to it waits, and leads to it. */
defineProps<{ change: PendingChange; to: string }>()
</script>

<template>
  <div
    class="flex items-center gap-2.5 border-t border-border px-5 py-2 text-small"
    :class="change.stale ? 'bg-warn-soft text-text' : 'bg-surface-raised text-text-muted'"
    data-testid="page-change-notice"
  >
    <KnowledgeGlyph shape="CHANGES" class="size-3.5" />
    <p class="min-w-0 flex-1">
      <template v-if="change.stale">
        A proposed {{ change.action === 'REMOVE' ? 'removal' : 'rewrite' }} of this page is out of date: the page is not as it was when proposed.
      </template>
      <template v-else>
        <TaskCodeChip v-if="change.sourceTaskCodes[0]" :code="change.sourceTaskCodes[0]" />
        <span v-else>A session</span>
        proposes to {{ change.action === 'REMOVE' ? 'remove' : 'rewrite' }} this page.
      </template>
    </p>
    <RouterLink v-slot="{ href, navigate }" :to="to" custom>
      <a :href="href" class="key-slate focus-ring inline-flex h-7 shrink-0 items-center rounded-control px-3 text-caption font-medium" data-testid="notice-review" @click="navigate">
        Review change
      </a>
    </RouterLink>
  </div>
</template>
