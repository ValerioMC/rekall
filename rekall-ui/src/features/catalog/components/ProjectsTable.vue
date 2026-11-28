<script setup lang="ts">
import { computed, ref } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import PaneBlock from '@/components/ui/PaneBlock.vue'
import SegmentedControl from '@/components/ui/SegmentedControl.vue'
import SortKey from '@/components/ui/SortKey.vue'
import ProjectsTableRow from '@/features/catalog/components/ProjectsTableRow.vue'
import { matchesStatusChoice, statusOptions } from '@/features/catalog/lib/project-filter'
import { DEFAULT_PROJECT_SORT, sortAfterPressing, sortProjects, type ProjectSort, type ProjectSortKey } from '@/features/catalog/lib/project-sort'
import { ALL_PROJECTS_COLUMNS, COMPANY_PROJECTS_COLUMNS } from '@/features/catalog/lib/project-table-columns'
import { PROJECT_STATUS_LABEL, type ProjectStatusChoice } from '@/features/catalog/model/project-status'
import { useConsoleStore } from '@/stores/console.store'
import type { Project } from '@/features/catalog/model/catalog'
import type { ProjectFigures } from '@/features/catalog/model/project-figures'

/** Projects as a table, narrowed by status and ordered by any of its columns, the ones waiting for review first. */
const props = defineProps<{ figures: readonly ProjectFigures[]; ofOneCompany: boolean }>()

defineEmits<{ delete: [project: Project]; newProject: [] }>()

interface Column {
  readonly label: string
  readonly key: ProjectSortKey | null
  readonly classes: string
}

const store = useConsoleStore()
const choice = ref<ProjectStatusChoice>('ALL')
const sort = ref<ProjectSort>(DEFAULT_PROJECT_SORT)

const options = computed(() => statusOptions(props.figures.map((one) => one.project)))
const shown = computed(() =>
  sortProjects(
    props.figures.filter((one) => matchesStatusChoice(one.project, choice.value)),
    sort.value
  )
)
const columns = computed<readonly Column[]>(() => [
  { label: 'Project', key: 'title', classes: '' },
  props.ofOneCompany
    ? { label: 'Anchor', key: null, classes: '@max-[820px]:hidden' }
    : { label: 'Company', key: 'company', classes: '@max-[820px]:hidden' },
  { label: 'Review', key: 'review', classes: 'justify-self-end' },
  { label: 'In progress', key: 'running', classes: 'justify-self-end' },
  { label: 'Open', key: 'open', classes: 'justify-self-end @max-[820px]:hidden' },
  { label: 'Done', key: 'done', classes: 'justify-self-end @max-[1060px]:hidden' },
  { label: 'Work', key: null, classes: '' },
  { label: 'This week', key: 'week', classes: 'justify-self-end @max-[820px]:hidden' },
  { label: 'Tokens', key: 'tokens', classes: 'justify-self-end @max-[1060px]:hidden' },
  { label: 'Updated', key: 'updated', classes: 'justify-self-end' }
])
const choiceName = computed(() => (choice.value === 'ALL' ? '' : `${PROJECT_STATUS_LABEL[choice.value].toLowerCase()} `))

/** Names run from A until turned round; every other column runs from the largest or the newest. */
function runsAscending(key: ProjectSortKey): boolean {
  return (key === 'title' || key === 'company') !== sort.value.reversed
}
</script>

<template>
  <PaneBlock title="Projects">
    <template #header>
      <SegmentedControl v-model="choice" :options="options" label="Status" size="sm" />
    </template>

    <div v-if="store.isLoading" class="flex flex-col gap-2 p-3" aria-hidden="true" data-testid="projects-loading">
      <div v-for="row in 5" :key="row" class="skeleton h-9 rounded-control" />
    </div>

    <template v-else-if="shown.length">
      <div class="min-h-8 border-b border-border text-caption text-text-subtle" :class="ofOneCompany ? COMPANY_PROJECTS_COLUMNS : ALL_PROJECTS_COLUMNS">
        <span v-for="column in columns" :key="column.label" class="flex" :class="column.classes">
          <SortKey
            v-if="column.key"
            :label="column.label"
            :active="sort.key === column.key"
            :ascending="runsAscending(column.key)"
            :data-testid="`sort-${column.key}`"
            @click="sort = sortAfterPressing(sort, column.key)"
          />
          <template v-else>{{ column.label }}</template>
        </span>
        <span v-if="!ofOneCompany" />
      </div>
      <ProjectsTableRow
        v-for="one in shown"
        :key="one.project.id"
        :figures="one"
        :of-one-company="ofOneCompany"
        :show-status="choice === 'ALL'"
        @delete="$emit('delete', one.project)"
      />
    </template>

    <div v-else class="flex flex-col items-center gap-2.5 px-5 py-9 text-center text-text-subtle" data-testid="projects-empty">
      <template v-if="figures.length">
        <h3 class="text-title font-semibold text-text">No {{ choiceName }}project</h3>
        <p>Pick another status.</p>
      </template>
      <template v-else>
        <h3 class="text-title font-semibold text-text">No project yet</h3>
        <p>A project holds this company's work.</p>
        <AppButton size="sm" data-testid="empty-new-project" @click="$emit('newProject')">+ New project</AppButton>
      </template>
    </div>
  </PaneBlock>
</template>
