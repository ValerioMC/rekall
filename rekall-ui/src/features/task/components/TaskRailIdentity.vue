<script setup lang="ts">
import { computed } from 'vue'
import CopyAnchorButton from '@/components/console/CopyAnchorButton.vue'
import TaskStatusMenu from '@/features/task/components/TaskStatusMenu.vue'
import { isEpic } from '@/features/catalog/model/catalog'
import type { TaskRow } from '@/features/task/model/task-row'
import { rkCommand } from '@/common/format/rk-command'

/** The top of the properties bar: the status pill that changes the status, and the copyable `/rk` anchor. */
const props = defineProps<{ row: TaskRow }>()

const task = computed(() => props.row.task)
const epic = computed(() => isEpic(task.value))
</script>

<template>
  <div class="flex min-w-0 gap-2 border-b border-border px-4 py-3" :class="epic ? 'flex-col items-start' : 'items-center'" data-testid="rail-identity">
    <TaskStatusMenu :row="row" class="shrink-0" />
    <div class="flex min-w-0 max-w-full items-center gap-2">
      <span class="anchor-chip min-w-0 truncate px-1.5 py-px font-mono text-caption" data-testid="task-anchor">{{ rkCommand(task.anchor) }}</span>
      <CopyAnchorButton :anchor="task.anchor" />
    </div>
  </div>
</template>
