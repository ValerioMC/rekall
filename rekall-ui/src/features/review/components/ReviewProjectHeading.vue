<script setup lang="ts">
import ProjectMark from '@/components/ui/ProjectMark.vue'
import type { Project } from '@/features/catalog/model/catalog'
import type { ProjectId } from '@/model/branded'

defineProps<{
  headingId: string
  projectId: ProjectId
  title: string
  company: string
  project?: Pick<Project, 'icon' | 'iconImageVersion'>
}>()
</script>

<template>
  <header class="flex items-center gap-3 border-b border-border bg-surface-raised px-4 py-2.5" data-testid="review-project-heading">
    <ProjectMark :project-id="projectId" :icon="project?.icon ?? 'folder'" :image-version="project?.iconImageVersion" :size="32" />
    <div class="min-w-0 [overflow-wrap:anywhere]">
      <h2 :id="headingId" class="text-title font-semibold text-text">{{ title }}</h2>
      <p v-if="company" class="mt-0.5 text-small text-text-muted">{{ company }}</p>
    </div>
  </header>
</template>
