<script setup lang="ts">
import { RouterLink } from 'vue-router'
import type { ProjectLine } from '@/features/principles/lib/move-impact'

defineProps<{ heading: string; hint?: string; lines: readonly ProjectLine[] }>()
</script>

<template>
  <section class="overflow-hidden rounded-card border border-border bg-surface" data-testid="project-receivers">
    <div class="px-4 pb-2 pt-3">
      <h3 class="text-title font-semibold text-text">{{ heading }}</h3>
      <p v-if="hint" class="mt-0.5 text-caption text-text-subtle">{{ hint }}</p>
    </div>
    <ul>
      <li v-for="line in lines" :key="`${line.projectId}-${line.why}`" class="border-t border-border">
        <RouterLink
          :to="`/projects/${line.projectId}/principles`"
          class="focus-ring-inset flat-control-feedback flex items-center gap-2.5 px-4 py-2 hover:bg-surface-raised"
          :data-testid="`principle-used-by-${line.projectId}`"
        >
          <span class="grid size-[18px] shrink-0 place-items-center rounded-key border border-border-strong bg-surface-hover text-micro font-semibold text-text" aria-hidden="true">
            {{ line.projectTitle.charAt(0).toUpperCase() }}
          </span>
          <span class="min-w-0 truncate">{{ line.projectTitle }}</span>
          <span class="ml-auto text-right text-small text-text-subtle">{{ line.why }}</span>
        </RouterLink>
      </li>
    </ul>
  </section>
</template>
