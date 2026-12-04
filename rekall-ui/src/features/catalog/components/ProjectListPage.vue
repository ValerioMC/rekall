<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import AppEmptyState from '@/components/ui/AppEmptyState.vue'
import FigureStrip from '@/components/ui/FigureStrip.vue'
import PaneHeadline from '@/components/ui/PaneHeadline.vue'
import ProjectDeleteDialog from '@/features/catalog/components/ProjectDeleteDialog.vue'
import ProjectsTable from '@/features/catalog/components/ProjectsTable.vue'
import RecordDialog from '@/features/catalog/components/RecordDialog.vue'
import { useProjectWork } from '@/features/catalog/composables/useProjectWork'
import { matchesStatusChoice } from '@/features/catalog/lib/project-filter'
import { reviewingOf, workStrip } from '@/features/catalog/lib/project-figures'
import { plural } from '@/features/connection/lib/connection-impact'
import { companyDraft, projectDraft, type RecordDraft } from '@/features/catalog/model/record-draft'
import { useConsoleStore } from '@/stores/console.store'
import type { Project } from '@/features/catalog/model/catalog'

/** The pane of the tree's All projects: their numbers added up, over one table of them. */
const store = useConsoleStore()
const router = useRouter()
const { figuresOf } = useProjectWork()

const editing = ref<RecordDraft | null>(null)
const deleting = ref<Project | null>(null)

const figures = computed(() => figuresOf(store.projects))
const listed = computed(() => figures.value.filter((one) => matchesStatusChoice(one.project, 'ALL')))
const summary = computed(
  () => `${plural(listed.value.length, 'project')} in ${plural(store.companies.length, 'company', 'companies')}`
)
const waitingForReview = computed(() => reviewingOf(listed.value))
const nothingToHoldAProject = computed(() => !store.isLoading && store.companies.length === 0)

function newProject(): void {
  const first = store.companies[0]
  if (first) editing.value = projectDraft(first.id)
}
</script>

<template>
  <div class="pane-page">
    <PaneHeadline title="All projects">
      {{ summary }}
      <template #actions>
        <AppButton v-if="waitingForReview > 0" variant="primary" data-testid="open-review" @click="router.push({ name: 'review' })">
          Review {{ waitingForReview }}
        </AppButton>
        <AppButton
          :variant="waitingForReview > 0 ? 'secondary' : 'primary'"
          :disabled="!store.companies.length"
          data-testid="new-project"
          @click="newProject"
        >
          + New project
        </AppButton>
      </template>
    </PaneHeadline>

    <AppEmptyState
      v-if="nothingToHoldAProject"
      title="Nothing here yet"
      description="A project belongs to a company, and there isn't one yet."
    >
      <AppButton size="sm" @click="editing = companyDraft()">+ New company</AppButton>
    </AppEmptyState>

    <template v-else>
      <FigureStrip :figures="workStrip(listed)" />
      <ProjectsTable
        :figures="figures"
        :companies="store.companies"
        :of-one-company="false"
        @delete="deleting = $event"
        @new-project="newProject"
      />
    </template>

    <Transition name="dialog">
      <RecordDialog v-if="editing" :draft="editing" @close="editing = null" />
    </Transition>
    <Transition name="dialog">
      <ProjectDeleteDialog v-if="deleting" :project="deleting" @cancel="deleting = null" @deleted="deleting = null" />
    </Transition>
  </div>
</template>
