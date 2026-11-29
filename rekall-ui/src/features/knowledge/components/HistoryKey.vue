<script setup lang="ts">
import { RouterLink } from 'vue-router'

/** The key that opens a record's kept versions, saying how many there are. */
defineProps<{ to: string; count: number }>()
</script>

<template>
  <RouterLink v-slot="{ href, navigate }" :to="to" custom>
    <a
      :href="href"
      class="key-slate focus-ring inline-flex h-7 items-center gap-1.5 rounded-control px-2.5 text-caption font-medium"
      data-testid="history-key"
      @click="navigate"
    >
      <svg class="size-3.5" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M8 4.5V8l2.5 1.5M2.8 6a5.5 5.5 0 1 1 0 4M2.5 3v3.2h3.2" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
      History
      <span class="min-w-5 rounded-full bg-surface-hover px-1.5 text-center text-micro font-semibold tabular-nums text-text-muted" data-testid="history-count">{{ count }}</span>
    </a>
  </RouterLink>
</template>
