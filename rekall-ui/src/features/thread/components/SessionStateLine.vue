<script setup lang="ts">
import { computed } from 'vue'
import { useTaskThread } from '../composables/useTaskThread'
import { lastMilestone } from '../lib/last-milestone'
import type { TaskStatus } from '../lib/status-of-task'
import { lastLine } from '../lib/status-words'
import StatusDot from './StatusDot.vue'
import StatusWord from './StatusWord.vue'

/** What a row of the all-sessions list says: the state of its work and the newest milestone. */
const props = defineProps<{ status: TaskStatus; now: number }>()

const thread = useTaskThread(() => props.status.taskId)
const line = computed(() => lastLine(props.status, lastMilestone(thread.value), props.now))
</script>

<template>
  <div class="flex min-w-0 items-center gap-2 text-caption" data-testid="session-state-line">
    <StatusDot :state="status.state" class="size-2 shrink-0 border-0" />
    <StatusWord :status="status" class="shrink-0" data-testid="terminal-dock-state" />
    <span class="min-w-0 truncate text-text-muted" data-testid="terminal-dock-last">{{ line }}</span>
  </div>
</template>
