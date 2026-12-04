<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import AnchorChip from '@/components/ui/AnchorChip.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppEmptyState from '@/components/ui/AppEmptyState.vue'
import FigureStrip from '@/components/ui/FigureStrip.vue'
import PaneHeadline from '@/components/ui/PaneHeadline.vue'
import ProjectMark from '@/components/ui/ProjectMark.vue'
import StatusPill from '@/components/ui/StatusPill.vue'
import CopyAnchorButton from '@/components/console/CopyAnchorButton.vue'
import ProjectSectionsLedger from '@/features/catalog/components/ProjectSectionsLedger.vue'
import ProjectTasksSummary from '@/features/catalog/components/ProjectTasksSummary.vue'
import { useProjectSections } from '@/features/catalog/composables/useProjectSections'
import { useProjectTasksStore } from '@/features/project/store/projectTasks.store'
import { useProjectWork } from '@/features/catalog/composables/useProjectWork'
import { workStrip } from '@/features/catalog/lib/project-figures'
import { PROJECT_STATUS_LABEL, PROJECT_STATUS_TONE } from '@/features/catalog/model/project-status'
import { relativeTime } from '@/common/format/relative-time'
import { useConsoleStore } from '@/stores/console.store'

/** The pane of a project picked in the tree: where it stands and what waits, and one link to each of its pages. */
const store = useConsoleStore()
const route = useRoute()
const router = useRouter()
const { rowsOf, figuresOf } = useProjectWork()
const projectTasks = useProjectTasksStore()

const project = computed(() => store.projects.find((candidate) => candidate.id === route.params.id) ?? null)
const figures = computed(() => (project.value ? figuresOf([project.value]) : []))
const rows = computed(() => (project.value ? rowsOf(project.value.id) : []))
const sections = useProjectSections(project, rows)
const waiting = computed(() => figures.value[0]?.reviewing ?? 0)

function openWaitingTasks(projectId: string): void {
  projectTasks.view = 'needs'
  void router.push(`/projects/${projectId}/tasks`)
}
</script>

<template>
  <div class="pane-page">
    <div v-if="store.isLoading" class="skeleton h-40 rounded-card" aria-hidden="true" />

    <template v-else-if="project">
      <PaneHeadline :title="project.title">
        <template #mark>
          <ProjectMark :project-id="project.id" :icon="project.icon" :image-version="project.iconImageVersion" :size="40" />
        </template>
        <div class="mt-1 flex flex-wrap items-center gap-2">
          <AnchorChip :anchor="project.anchor" />
          <CopyAnchorButton :anchor="project.anchor" />
          <StatusPill :tone="PROJECT_STATUS_TONE[project.status]">{{ PROJECT_STATUS_LABEL[project.status] }}</StatusPill>
          <RouterLink
            :to="{ name: 'companies', params: { id: project.companyId } }"
            class="focus-ring rounded-control px-2 py-1 text-small text-text-muted hover:bg-surface-raised hover:text-text"
            data-testid="summary-company"
          >
            {{ project.companyName }}
          </RouterLink>
          <span class="text-small">updated {{ relativeTime(project.updatedAt) }}</span>
        </div>
        <p v-if="project.repoFolder" class="mt-1.5 truncate font-mono text-caption text-text-subtle" :title="project.repoFolder" data-testid="summary-folder">
          {{ project.repoFolder }}
        </p>
        <template #actions>
          <AppButton
            v-if="waiting > 0"
            variant="primary"
            data-testid="open-waiting"
            @click="openWaitingTasks(project.id)"
          >
            Review {{ waiting }} waiting
          </AppButton>
          <AppButton v-else data-testid="open-tasks" @click="router.push(`/projects/${project.id}/tasks`)">Open tasks</AppButton>
        </template>
      </PaneHeadline>

      <FigureStrip :figures="workStrip(figures)" />
      <div class="grid grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] items-start gap-4 @max-[940px]:grid-cols-1">
        <ProjectTasksSummary :rows="rows" />
        <ProjectSectionsLedger :project-id="project.id" :rows="sections" />
      </div>
    </template>

    <AppEmptyState
      v-else
      title="This project no longer exists"
      description="It was deleted, possibly from another window."
      data-testid="project-not-found"
    >
      <AppButton size="sm" @click="router.replace('/projects')">Back to projects</AppButton>
    </AppEmptyState>
  </div>
</template>
