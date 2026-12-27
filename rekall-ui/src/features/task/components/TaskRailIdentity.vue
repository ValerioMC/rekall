<script setup lang="ts">
import { computed } from 'vue'
import CopyAnchorButton from '@/components/console/CopyAnchorButton.vue'
import TaskDependenciesField from '@/features/dependency/components/TaskDependenciesField.vue'
import TaskStatusMenu from '@/features/task/components/TaskStatusMenu.vue'
import TaskWorkLines from '@/features/task/components/TaskWorkLines.vue'
import type { TaskRow } from '@/features/task/model/task-row'
import { rkCommand } from '@/common/format/rk-command'

/** The top of the properties bar: the task's status, what its sessions do, the copyable `/rk` anchor and its prerequisites. */
const props = defineProps<{ row: TaskRow }>()

const task = computed(() => props.row.task)
</script>

<template>
  <div class="flex min-w-0 flex-col items-start gap-3 border-b border-border py-3 pl-4 pr-1.5" data-testid="rail-identity">
    <dl class="grid w-full grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-3.5 gap-y-2 text-small text-text">
      <dt class="text-text-subtle">Status</dt>
      <dd class="flex min-w-0"><TaskStatusMenu :row="row" class="shrink-0" /></dd>
      <TaskWorkLines :row="row" />
    </dl>
    <div class="flex min-w-0 max-w-full items-center gap-2">
      <span class="anchor-chip min-w-0 truncate px-1.5 py-px font-mono text-caption" data-testid="task-anchor">{{ rkCommand(task.anchor) }}</span>
      <CopyAnchorButton :anchor="task.anchor" />
    </div>
    <TaskDependenciesField :task="task" class="w-full" />
  </div>
</template>
