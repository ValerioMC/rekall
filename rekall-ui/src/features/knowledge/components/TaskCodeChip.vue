<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { useConsoleStore } from '@/stores/console.store'

/** The task something came from, as its anchor: a link to it while the console still lists the task. */
const props = defineProps<{ code: string }>()

const store = useConsoleStore()
const task = computed(() => store.tasks.find((candidate) => candidate.code === props.code) ?? null)
</script>

<template>
  <RouterLink
    v-if="task"
    :to="`/task/${task.id}`"
    class="focus-ring anchor-chip whitespace-nowrap px-1.5 py-px text-caption transition-colors hover:text-anchor-strong"
    :title="`Open ${code}`"
    data-testid="task-code-chip"
  >
    task:{{ code }}
  </RouterLink>
  <span v-else class="anchor-chip whitespace-nowrap px-1.5 py-px text-caption" data-testid="task-code-chip">task:{{ code }}</span>
</template>
