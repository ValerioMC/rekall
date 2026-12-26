<script setup lang="ts">
import { computed } from 'vue'
import ProjectMark from '@/components/ui/ProjectMark.vue'
import type { Project } from '@/features/catalog/model/catalog'
import type { ProjectId } from '@/model/branded'

const props = defineProps<{
  headingId: string
  projectId: ProjectId
  title: string
  company: string
  waiting: string
  project?: Pick<Project, 'icon' | 'iconImageVersion'>
}>()

const meta = computed(() => [props.company, props.waiting].filter(Boolean).join(' · '))
</script>

<template>
  <header class="project-head review-columns border-b border-border bg-surface-raised py-2.5" data-testid="review-project-heading">
    <ProjectMark class="mark" :project-id="projectId" :icon="project?.icon ?? 'folder'" :image-version="project?.iconImageVersion" :size="32" />
    <div class="name min-w-0 [overflow-wrap:anywhere]">
      <h2 :id="headingId" class="text-title font-semibold text-text">{{ title }}</h2>
      <div class="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <p class="text-small tabular-nums text-text-muted">{{ meta }}</p>
        <slot />
      </div>
    </div>
    <div v-if="$slots.action" class="action">
      <slot name="action" />
    </div>
  </header>
</template>

<style scoped>
.project-head { grid-template-areas: 'mark name name name name action'; }
.mark { grid-area: mark; }
.name { grid-area: name; }
.action { grid-area: action; }

@container (max-width: 64rem) {
  .project-head { grid-template-areas: 'mark name name name action'; }
}

@container (max-width: 39rem) {
  .project-head { grid-template-areas: 'mark name name' '. action action'; row-gap: 8px; }
  .action { justify-self: end; width: 10rem; }
}
</style>
