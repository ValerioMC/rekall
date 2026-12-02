<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import AppEmptyState from '@/components/ui/AppEmptyState.vue'
import CompanyMark from '@/components/ui/CompanyMark.vue'
import FigureStrip from '@/components/ui/FigureStrip.vue'
import PaneHeadline from '@/components/ui/PaneHeadline.vue'
import CompanyDeleteDialog from '@/features/catalog/components/CompanyDeleteDialog.vue'
import ProjectsTable from '@/features/catalog/components/ProjectsTable.vue'
import RecordDialog from '@/features/catalog/components/RecordDialog.vue'
import { useCompanyInView } from '@/features/catalog/composables/useCompanyInView'
import { useProjectWork } from '@/features/catalog/composables/useProjectWork'
import { matchesStatusChoice } from '@/features/catalog/lib/project-filter'
import { workStrip } from '@/features/catalog/lib/project-figures'
import CompanyConnections from '@/features/connection/components/CompanyConnections.vue'
import { relativeTime } from '@/common/format/relative-time'
import { companyDraft, projectDraft, type RecordDraft } from '@/features/catalog/model/record-draft'
import { useConsoleStore } from '@/stores/console.store'

/** The pane of a company: its numbers, its projects and the connections shared with it. */
const store = useConsoleStore()
const router = useRouter()
const company = useCompanyInView()
const { figuresOf } = useProjectWork()

const editing = ref<RecordDraft | null>(null)
const deleting = ref(false)

const figures = computed(() => figuresOf(store.projects.filter((project) => project.companyId === company.value?.id)))
const listed = computed(() => figures.value.filter((one) => matchesStatusChoice(one.project, 'ALL')))

function newProject(): void {
  if (company.value) editing.value = projectDraft(company.value.id)
}

function leaveDeletedCompany(): void {
  deleting.value = false
  void router.replace('/companies')
}
</script>

<template>
  <div class="pane-page">
    <div v-if="store.isLoading" role="status" aria-busy="true" aria-label="Loading company">
      <span class="sr-only">Loading company…</span>
      <div class="skeleton h-40 rounded-card" aria-hidden="true" />
    </div>

    <template v-else-if="company">
      <PaneHeadline :title="company.name">
        <template #mark>
          <CompanyMark :company-id="company.id" :name="company.name" :image-version="company.logoImageVersion" :size="40" />
        </template>
        <template v-if="company.description">{{ company.description }} </template>
        Updated {{ relativeTime(company.updatedAt) }}.
        <template #actions>
          <AppButton variant="ghost" data-testid="edit-company" @click="editing = companyDraft(company)">Edit</AppButton>
          <AppButton variant="danger-quiet" data-testid="delete-company" @click="deleting = true">Delete</AppButton>
          <AppButton variant="primary" data-testid="new-company-project" @click="newProject">+ New project</AppButton>
        </template>
      </PaneHeadline>

      <FigureStrip v-if="figures.length" :figures="workStrip(listed)" />
      <ProjectsTable :key="company.id" :figures="figures" of-one-company @new-project="newProject" />
      <CompanyConnections :company="company" />
    </template>

    <AppEmptyState
      v-else-if="store.companies.length"
      title="This company no longer exists"
      description="It was deleted, possibly from another window."
      data-testid="company-not-found"
    >
      <AppButton size="sm" @click="router.replace('/companies')">Back to companies</AppButton>
    </AppEmptyState>

    <AppEmptyState
      v-else
      title="No company yet"
      description="A company is the outermost record: it holds the projects, and those hold the work."
    >
      <AppButton size="sm" data-testid="new-company" @click="editing = companyDraft()">+ New company</AppButton>
    </AppEmptyState>

    <Transition name="dialog">
      <RecordDialog v-if="editing" :draft="editing" @close="editing = null" />
    </Transition>
    <Transition name="dialog">
      <CompanyDeleteDialog v-if="deleting && company" :company="company" @cancel="deleting = false" @deleted="leaveDeletedCompany" />
    </Transition>
  </div>
</template>
