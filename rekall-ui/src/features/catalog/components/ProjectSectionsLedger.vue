<script setup lang="ts">
import { RouterLink } from 'vue-router'
import PaneBlock from '@/components/ui/PaneBlock.vue'
import ProjectSectionGlyph from '@/features/catalog/components/ProjectSectionGlyph.vue'
import type { SectionRow } from '@/features/catalog/lib/project-sections'
import { plural } from '@/features/connection/lib/connection-impact'
import type { ProjectId } from '@/model/branded'

/** One row for each page of a project, each a link straight to it, so a page is one move from the overview. */
defineProps<{ projectId: ProjectId; rows: readonly SectionRow[] }>()
</script>

<template>
  <PaneBlock title="Sections" data-testid="project-sections">
    <template #header>
      <p class="text-small text-text-subtle">{{ plural(rows.length, 'page') }}</p>
    </template>
    <ul>
      <li
        v-for="row in rows"
        :key="row.tab"
        class="group relative grid min-h-13 grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-3.5 border-b border-border px-4 py-2 last:border-b-0 focus-within:bg-surface-raised hover:bg-surface-raised"
        :data-testid="`section-${row.tab}`"
      >
        <ProjectSectionGlyph :tab="row.tab" class="text-text-subtle group-hover:text-text" />
        <div class="min-w-0">
          <RouterLink
            :to="`/projects/${projectId}/${row.tab}`"
            class="focus-ring-inset block text-body font-medium text-text after:absolute after:inset-0"
          >
            {{ row.label }}
          </RouterLink>
          <p class="truncate text-caption text-text-subtle">{{ row.line }}</p>
        </div>
        <div class="flex items-center gap-2 text-caption tabular-nums text-text-muted">
          <span v-if="row.attention" class="size-1.5 rounded-full bg-warn" role="img" aria-label="Needs attention" />
          <span v-if="row.waiting" class="rounded-full bg-accent-soft px-2 py-px text-micro font-medium text-accent-strong" data-testid="section-waiting">
            {{ row.waiting }} waiting
          </span>
          <span v-if="row.count" class="font-mono">{{ row.count }}</span>
        </div>
        <svg class="size-3.5 -translate-x-1 text-text-subtle opacity-0 transition group-hover:translate-x-0 group-hover:opacity-100 group-focus-within:translate-x-0 group-focus-within:opacity-100 motion-reduce:transition-none" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="m5 3 4 4-4 4" />
        </svg>
      </li>
    </ul>
  </PaneBlock>
</template>
