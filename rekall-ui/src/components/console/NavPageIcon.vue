<script setup lang="ts">
import type { NavIcon } from '@/model/nav-tab'

defineProps<{ icon: NavIcon }>()

const PATHS: Readonly<Record<NavIcon, string>> = {
  review: 'm2 4 1.5 1.5L6 3M2 11l1.5 1.5L6 10M9 4h5M9 11h5',
  projects: 'M2 4.5a1 1 0 0 1 1-1h3.2l1.5 1.7H13a1 1 0 0 1 1 1v5.8a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1z',
  time: 'M8 2.2a5.8 5.8 0 1 0 0 11.6 5.8 5.8 0 0 0 0-11.6zM8 4.8V8l2.4 1.6',
  library: 'M3 2.8h2.4v10.4H3zM6.6 2.8H9v10.4H6.6zM10.2 3.4l2.3-.6 2 10-2.3.5z',
  security: 'M8 1.8 13 3.6v4c0 3.2-2.1 5.4-5 6.6-2.9-1.2-5-3.4-5-6.6v-4z',
  settings:
    'M8 5.8a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4zM8 1.8v2M8 12.2v2M1.8 8h2M12.2 8h2M3.6 3.6 5 5M11 11l1.4 1.4M12.4 3.6 11 5M5 11l-1.4 1.4'
}
</script>

<template>
  <svg class="size-4 shrink-0" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path :d="PATHS[icon]" />
  </svg>
</template>
