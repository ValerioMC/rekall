<script setup lang="ts">
import { computed } from 'vue'
import CopyAnchorButton from '@/components/console/CopyAnchorButton.vue'
import ReviewClaimRow from '@/features/review/components/ReviewClaimRow.vue'
import type { ReviewTaskGroup } from '@/features/review/lib/review-groups'
import { useConsoleStore } from '@/stores/console.store'
import type { ReviewItem } from '@/features/catalog/model/review'

/** The claims waiting on one task, under the task's title, anchor and project. */
const props = defineProps<{ group: ReviewTaskGroup; selectedKey: string | null }>()

defineEmits<{ open: [item: ReviewItem] }>()

const store = useConsoleStore()
const task = computed(() => store.tasks.find((candidate) => candidate.id === props.group.taskId) ?? null)
</script>

<template>
  <section class="overflow-hidden rounded-card border border-border bg-surface" :aria-label="group.taskTitle" data-testid="review-group">
    <header class="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 border-b border-border px-4 pt-3 pb-2.5">
      <h2 class="min-w-0 text-title font-semibold text-text [overflow-wrap:anywhere]" data-testid="review-group-title">{{ group.taskTitle }}</h2>
      <span class="inline-flex items-center gap-1 font-mono text-caption text-anchor">
        {{ group.anchor }}
        <CopyAnchorButton :anchor="group.anchor" class="!size-5" />
      </span>
      <span v-if="task" class="text-small text-text-muted">{{ task.companyName }} · {{ task.projectTitle }}</span>
    </header>
    <ul>
      <ReviewClaimRow v-for="item in group.items" :key="item.key" :item="item" :selected="item.key === selectedKey" @open="$emit('open', item)" />
    </ul>
  </section>
</template>
