<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import AnchorChip from '@/components/ui/AnchorChip.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppEmptyState from '@/components/ui/AppEmptyState.vue'
import FigureStrip from '@/components/ui/FigureStrip.vue'
import PaneHeadline from '@/components/ui/PaneHeadline.vue'
import ProjectMark from '@/components/ui/ProjectMark.vue'
import StatusPill from '@/components/ui/StatusPill.vue'
import CopyAnchorButton from '@/components/console/CopyAnchorButton.vue'
import ProjectDeleteDialog from '@/features/catalog/components/ProjectDeleteDialog.vue'
import ProjectFacts from '@/features/catalog/components/ProjectFacts.vue'
import ProjectTasksSummary from '@/features/catalog/components/ProjectTasksSummary.vue'
import { useProjectWork } from '@/features/catalog/composables/useProjectWork'
import { workStrip } from '@/features/catalog/lib/project-figures'
import { PROJECT_STATUS_LABEL, PROJECT_STATUS_TONE } from '@/features/catalog/model/project-status'
import { useConsoleStore } from '@/stores/console.store'

/** The pane of a project picked in the tree: where it stands and what waits, with the way to its full page. */
const store = useConsoleStore()
const route = useRoute()
const router = useRouter()
const { rowsOf, figuresOf } = useProjectWork()

const deleting = ref(false)

const project = computed(() => store.projects.find((candidate) => candidate.id === route.params.id) ?? null)
const figures = computed(() => (project.value ? figuresOf([project.value]) : []))

function leaveDeletedProject(): void {
  deleting.value = false
  void router.replace('/projects')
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
        </div>
        <template #actions>
          <AppButton variant="ghost" data-testid="edit-project" @click="router.push(`/projects/${project.id}/settings`)">Edit</AppButton>
          <AppButton variant="danger-quiet" data-testid="delete-project" @click="deleting = true">Delete</AppButton>
          <AppButton variant="primary" data-testid="open-project" @click="router.push(`/projects/${project.id}`)">Open project</AppButton>
        </template>
      </PaneHeadline>

      <FigureStrip :figures="workStrip(figures)" />
      <div class="grid grid-cols-2 items-start gap-4 @max-[940px]:grid-cols-1">
        <ProjectTasksSummary :rows="rowsOf(project.id)" />
        <ProjectFacts :project="project" />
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

    <Transition name="dialog">
      <ProjectDeleteDialog v-if="deleting && project" :project="project" @cancel="deleting = false" @deleted="leaveDeletedProject" />
    </Transition>
  </div>
</template>
