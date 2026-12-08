<script setup lang="ts">
import type { PlaceKind } from '@/common/shell/history-place'

/** What a place of the history trail is: a task, a project page or a screen, or a dashed ring once it is gone. */
defineProps<{ kind: PlaceKind; gone: boolean }>()
</script>

<template>
  <svg class="size-3.5 shrink-0" viewBox="0 0 16 16" fill="none" aria-hidden="true" :data-kind="gone ? 'gone' : kind">
    <template v-if="gone">
      <circle cx="8" cy="8" r="5.5" stroke="currentColor" stroke-width="1.3" stroke-dasharray="2.2 1.8" />
      <path d="M5.6 8h4.8" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" />
    </template>
    <template v-else-if="kind === 'task'">
      <rect x="2.5" y="2.5" width="11" height="11" rx="2" stroke="currentColor" stroke-width="1.3" />
      <path d="m5.2 8.2 1.9 1.8 3.7-4" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" />
    </template>
    <path
      v-else-if="kind === 'project'"
      d="M2 4.5c0-.6.4-1 1-1h3.2l1.4 1.6H13c.6 0 1 .4 1 1v6.4c0 .6-.4 1-1 1H3c-.6 0-1-.4-1-1z"
      stroke="currentColor"
      stroke-width="1.3"
      stroke-linejoin="round"
    />
    <template v-else>
      <rect x="2" y="3" width="12" height="10" rx="1.5" stroke="currentColor" stroke-width="1.3" />
      <path d="M2 6h12" stroke="currentColor" stroke-width="1.3" />
    </template>
  </svg>
</template>
