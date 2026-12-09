<script setup lang="ts">
import { computed } from 'vue'
import ReviewGlyph from '@/features/task/components/ReviewGlyph.vue'
import { reviewText, workingDetail } from '@/features/task/lib/task-work'
import type { TaskRow } from '@/features/task/model/task-row'

/** The Session and Review lines of a task's facts, inside the caller's `dl`. A quiet line reads None, so the block keeps its shape. */
const props = defineProps<{ row: TaskRow }>()

const working = computed(() => props.row.working)
</script>

<template>
  <dt class="text-text-subtle">Session</dt>
  <dd class="min-w-0" data-testid="task-session-line">
    <span v-if="working" class="flex items-start gap-1.5 text-session-strong">
      <span class="session-orb mt-[0.45em] size-[7px] shrink-0 rounded-full bg-session" aria-hidden="true" />
      <span class="min-w-0">Working <span class="text-text-muted">on {{ workingDetail(working) }}</span></span>
    </span>
    <span v-else class="text-text-subtle">None</span>
  </dd>
  <dt class="text-text-subtle">Review</dt>
  <dd class="min-w-0" data-testid="task-review-line">
    <span v-if="row.needs > 0" class="flex items-start gap-1.5 text-accent-strong">
      <ReviewGlyph class="mt-[0.15em]" />
      <span class="min-w-0">{{ reviewText(row) }}</span>
    </span>
    <span v-else class="text-text-subtle">None</span>
  </dd>
</template>
