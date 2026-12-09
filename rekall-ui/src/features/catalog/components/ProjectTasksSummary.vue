<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import AnchorChip from '@/components/ui/AnchorChip.vue'
import PaneBlock from '@/components/ui/PaneBlock.vue'
import StatusPill from '@/components/ui/StatusPill.vue'
import { plural } from '@/features/connection/lib/connection-impact'
import TaskWork from '@/features/task/components/TaskWork.vue'
import { hasWork } from '@/features/task/lib/task-work'
import { TASK_STATUS_LABEL, TASK_STATUS_TONE } from '@/features/catalog/model/task-status'
import type { TaskRow } from '@/features/task/model/task-row'

/** A project's tasks that ask for a person, then the ones under way. */
const props = defineProps<{ rows: readonly TaskRow[] }>()

const waiting = computed(() => props.rows.filter((row) => row.needs > 0))
const underWay = computed(() =>
  props.rows.filter((row) => row.needs === 0 && ['running', 'progress', 'blocked'].includes(row.kind))
)
const groups = computed(() =>
  [
    { title: 'Waiting for you', rows: waiting.value },
    { title: 'In progress', rows: underWay.value }
  ].filter((group) => group.rows.length > 0)
)
</script>

<template>
  <PaneBlock>
    <p v-if="!groups.length" class="px-5 py-8 text-center text-text-subtle" data-testid="summary-quiet">
      Nothing waits for you or is under way in this project.
    </p>
    <section v-for="group in groups" :key="group.title" class="border-t border-border first:border-t-0" data-testid="task-group">
      <header class="flex min-h-12 items-center gap-2.5 border-b border-border px-3">
        <h2 class="flex-1 text-title font-semibold text-text">{{ group.title }}</h2>
        <p class="text-small text-text-subtle">{{ plural(group.rows.length, 'task') }}</p>
      </header>
      <ul>
        <li
          v-for="row in group.rows"
          :key="row.task.id"
          class="relative grid min-h-(--spacing-row) grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3.5 border-b border-border px-3 last:border-b-0 focus-within:bg-surface-raised hover:bg-surface-raised"
          data-testid="summary-task"
        >
          <AnchorChip class="relative z-10" :anchor="row.task.anchor" />
          <RouterLink :to="`/task/${row.task.id}`" class="focus-ring truncate text-text after:absolute after:inset-0">
            {{ row.task.title }}
          </RouterLink>
          <span class="flex items-center gap-3">
            <TaskWork v-if="hasWork(row)" :row="row" :words="false" />
            <StatusPill :tone="TASK_STATUS_TONE[row.task.status]">{{ TASK_STATUS_LABEL[row.task.status] }}</StatusPill>
          </span>
        </li>
      </ul>
    </section>
  </PaneBlock>
</template>
