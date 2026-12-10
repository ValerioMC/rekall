<script setup lang="ts">
import { RouterLink } from 'vue-router'
import StepSeal from '@/features/steps/components/StepSeal.vue'

/** The queue is clear: the large done seal, stamped as it arrives. */
</script>

<template>
  <div class="grid min-h-0 flex-1 place-items-center px-6 py-10 text-center" data-testid="review-empty">
    <div class="flex flex-col items-center gap-4">
      <div class="size-21" aria-hidden="true"><StepSeal state="DONE" complete arriving /></div>
      <p class="text-display font-semibold text-text">Nothing waits for you.</p>
      <p class="text-body text-text-muted">Claims and knowledge changes appear here when sessions hand in work.</p>
      <RouterLink :to="{ name: 'projects' }" class="focus-ring key-slate inline-flex h-8 items-center rounded-control px-3.5 text-body">
        Open the projects
      </RouterLink>
    </div>
  </div>
</template>
