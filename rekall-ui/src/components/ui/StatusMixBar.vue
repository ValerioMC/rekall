<script lang="ts">
import type { TaskStatus } from '@/features/catalog/model/task-status'

export const STATUS_MIX_COLOR: Readonly<Record<TaskStatus, string>> = {
  IN_PROGRESS: 'var(--color-accent)',
  TODO: 'var(--color-text-subtle)',
  BLOCKED: 'var(--color-danger)',
  BACKLOG: 'var(--color-border-strong)',
  DONE: 'var(--color-safe)'
}
</script>

<script setup lang="ts">
import { computed } from 'vue'
import { TASK_STATUS_LABEL, TASK_STATUS_ORDER } from '@/features/catalog/model/task-status'
import type { Task } from '@/features/catalog/model/catalog'

const props = withDefaults(defineProps<{ tasks: readonly Task[]; size?: 'sm' | 'md' }>(), {
  size: 'sm'
})

const segments = computed(() =>
  TASK_STATUS_ORDER.map((status) => ({
    status,
    count: props.tasks.filter((t) => t.status === status).length
  })).filter((s) => s.count > 0)
)

const summary = computed(
  () => segments.value.map((s) => `${s.count} ${TASK_STATUS_LABEL[s.status]}`).join(', ') || 'No tasks'
)
</script>

<template>
  <!-- Segments are separated by a hairline gap rather than butted together: two statuses in
       adjacent hues (in progress and blocked) otherwise blur into one colour at 4px tall. -->
  <div
    class="flex w-full gap-0.5 overflow-hidden rounded-full bg-surface-raised"
    :class="size === 'sm' ? 'h-1' : 'h-1.5'"
    role="img"
    :aria-label="summary"
  >
    <span
      v-for="segment in segments"
      :key="segment.status"
      class="min-w-[3px] basis-0 transition-[flex-grow] duration-(--motion-move)"
      :style="{ flexGrow: segment.count, backgroundColor: STATUS_MIX_COLOR[segment.status] }"
    />
  </div>
</template>
