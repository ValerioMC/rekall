<script setup lang="ts">
import { computed } from 'vue'
import ReviewGlyph from '@/features/task/components/ReviewGlyph.vue'
import { reviewName, reviewText, workingName, workingPlace } from '@/features/task/lib/task-work'
import type { TaskRow } from '@/features/task/model/task-row'

/**
 * What sessions do on a task, beside its status and never as a pill: the step a session works and
 * what waits for review. Without `words` each fact is its glyph and count, named for a screen reader.
 */
const props = defineProps<{ row: TaskRow; words: boolean }>()

const working = computed(() => props.row.working)
</script>

<template>
  <span class="flex min-w-0 items-center whitespace-nowrap text-small" :class="words ? 'gap-3' : 'gap-2.5'" data-testid="task-work">
    <span v-if="working" class="inline-flex min-w-0 items-center gap-1.5 text-session-strong" :title="workingName(working)" data-testid="task-work-session">
      <span class="session-orb shrink-0 rounded-full bg-session" :class="words ? 'size-[7px]' : 'size-[9px]'" aria-hidden="true" />
      <span v-if="words" class="truncate">Working <span class="text-text-muted">{{ workingPlace(working) }}</span></span>
      <span v-else class="sr-only">{{ workingName(working) }}</span>
    </span>
    <span v-if="row.needs > 0" class="inline-flex min-w-0 items-center gap-1.5 text-accent-strong" :title="reviewName(row)" data-testid="task-work-review">
      <ReviewGlyph />
      <span v-if="words" class="truncate">{{ reviewText(row) }}</span>
      <template v-else>
        <span class="font-mono text-caption tabular-nums" aria-hidden="true">{{ row.needs }}</span>
        <span class="sr-only">{{ reviewName(row) }}</span>
      </template>
    </span>
  </span>
</template>
