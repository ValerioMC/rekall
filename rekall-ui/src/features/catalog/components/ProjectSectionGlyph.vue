<script setup lang="ts">
import type { ProjectTab } from '@/features/project/model/project-page'

defineProps<{ tab: ProjectTab }>()

const PATHS: Readonly<Record<ProjectTab, string>> = {
  tasks: 'M2.5 4h11M2.5 8h11M2.5 12h6.5',
  blueprint: 'M3 2.5h10a.5.5 0 0 1 .5.5v10a.5.5 0 0 1-.5.5H3a.5.5 0 0 1-.5-.5V3a.5.5 0 0 1 .5-.5zM2.5 6.5h11M6.5 6.5v7',
  knowledge: 'M3.5 3.3A1.3 1.3 0 0 1 4.8 2H13v9.5H4.8a1.3 1.3 0 0 0-1.3 1.3zM3.5 12.8A1.3 1.3 0 0 0 4.8 14H13v-2.5M6.5 5.5h4',
  principles: 'M3 4h6.5M3 8h10M3 12h8M12.5 3.5v2',
  diagrams: 'M2.5 2.5h4v3.5h-4zM9.5 10h4v3.5h-4zM4.5 6v2.5h5',
  deployment: 'M2.5 3.5h11v4h-11zM2.5 9h11v4h-11zM5 5.5h.01M5 11h.01',
  connections: 'M6.5 9.5l3-3M7.8 4.2l.9-.9a2.4 2.4 0 0 1 3.4 3.4l-1 .9M8.2 11.8l-.9.9a2.4 2.4 0 0 1-3.4-3.4l1-.9',
  settings:
    'M8 5.8a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4zM8 1.8v2M8 12.2v2M1.8 8h2M12.2 8h2M3.6 3.6 5 5M11 11l1.4 1.4M12.4 3.6 11 5M5 11l-1.4 1.4'
}
</script>

<template>
  <svg class="size-4.5 shrink-0" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path :d="PATHS[tab]" />
  </svg>
</template>
