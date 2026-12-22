<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useConsoleStore } from '@/stores/console.store'
import { usePageVisitStore } from '@/stores/pageVisit.store'

/** The way back to the wrapup whose link opened this page or proposal; nothing when it was opened any other way. */
const router = useRouter()
const store = useConsoleStore()
const visits = usePageVisitStore()
const task = computed(() => store.tasks.find((candidate) => candidate.id === visits.arrived?.taskId) ?? null)
</script>

<template>
  <nav v-if="task" class="flex min-w-0 shrink-0 items-center gap-2.5" aria-label="Way back" data-testid="wrapup-return">
    <button
      type="button"
      class="key-slate focus-ring inline-flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-control px-3 text-caption font-medium"
      data-testid="wrapup-return-key"
      @click="router.back()"
    >
      <svg class="size-3 shrink-0" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="m10 4-4 4 4 4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
      Back to wrapup
    </button>
    <p class="flex min-w-0 gap-2 text-small text-text-muted">
      <span class="shrink-0">{{ task.code }}</span>
      <span class="truncate">{{ task.title }}</span>
    </p>
  </nav>
</template>
