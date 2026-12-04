<script setup lang="ts">
import { computed, ref } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import PaneBlock from '@/components/ui/PaneBlock.vue'
import SegmentedControl, { type SegmentOption } from '@/components/ui/SegmentedControl.vue'
import SortKey from '@/components/ui/SortKey.vue'
import ProjectsCompanyHeader from '@/features/catalog/components/ProjectsCompanyHeader.vue'
import ProjectsTableRow from '@/features/catalog/components/ProjectsTableRow.vue'
import { matchesStatusChoice, statusOptions } from '@/features/catalog/lib/project-filter'
import { groupProjectsByCompany } from '@/features/catalog/lib/project-groups'
import { DEFAULT_PROJECT_SORT, sortAfterPressing, sortProjects, type ProjectSort, type ProjectSortKey } from '@/features/catalog/lib/project-sort'
import { ALL_PROJECTS_COLUMNS, COMPANY_PROJECTS_COLUMNS, anchorTrack } from '@/features/catalog/lib/project-table-columns'
import { PROJECT_STATUS_LABEL, type ProjectStatusChoice } from '@/features/catalog/model/project-status'
import { useConsoleStore } from '@/stores/console.store'
import type { Company, Project } from '@/features/catalog/model/catalog'
import type { ProjectFigures } from '@/features/catalog/model/project-figures'
import type { CompanyId } from '@/model/branded'

/** Projects as a table, grouped by company by default on All projects or shown flat, narrowed by status and ordered by column. */
const props = withDefaults(
  defineProps<{
    figures: readonly ProjectFigures[]
    ofOneCompany: boolean
    companies?: readonly Company[]
  }>(),
  { companies: () => [] }
)

defineEmits<{ delete: [project: Project]; newProject: [] }>()

type ProjectViewMode = 'grouped' | 'flat'

interface Column {
  readonly label: string
  readonly key: ProjectSortKey | null
  readonly classes: string
}

const VIEW_OPTIONS: readonly SegmentOption<ProjectViewMode>[] = [
  { value: 'grouped', label: 'By company' },
  { value: 'flat', label: 'Flat' }
]

const store = useConsoleStore()
const choice = ref<ProjectStatusChoice>('ALL')
const sort = ref<ProjectSort>(DEFAULT_PROJECT_SORT)
const viewMode = ref<ProjectViewMode>('grouped')
const collapsed = ref<ReadonlySet<CompanyId>>(new Set())

const grouped = computed(() => !props.ofOneCompany && viewMode.value === 'grouped')
const options = computed(() => statusOptions(props.figures.map((one) => one.project)))
const filtered = computed(() => props.figures.filter((one) => matchesStatusChoice(one.project, choice.value)))
const shown = computed(() => sortProjects(filtered.value, sort.value))
const groups = computed(() => (grouped.value ? groupProjectsByCompany(props.companies, filtered.value, sort.value) : []))
const tableStyle = computed(() => ({
  '--anchor-track': anchorTrack(
    props.figures.map((one) => one.project.anchor),
    props.ofOneCompany || grouped.value
  )
}))
const companyLogos = computed(() => new Map(props.companies.map((company) => [company.id, company.logoImageVersion])))

const columns = computed<readonly Column[]>(() => [
  { label: 'Project', key: 'title', classes: '' },
  props.ofOneCompany || grouped.value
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

function columnSortState(key: ProjectSortKey | null): 'ascending' | 'descending' | 'none' | undefined {
  if (!key) return undefined
  if (sort.value.key !== key) return 'none'
  return runsAscending(key) ? 'ascending' : 'descending'
}

function isCollapsed(companyId: CompanyId): boolean {
  return collapsed.value.has(companyId)
}

function toggleCompany(companyId: CompanyId): void {
  const next = new Set(collapsed.value)
  if (next.has(companyId)) next.delete(companyId)
  else next.add(companyId)
  collapsed.value = next
}

function pressSort(key: ProjectSortKey): void {
  if (key === 'company') viewMode.value = 'flat'
  sort.value = sortAfterPressing(sort.value, key)
}
</script>

<template>
  <PaneBlock title="Projects">
    <template v-if="figures.length" #header>
      <div class="flex flex-wrap items-center gap-2">
        <SegmentedControl v-if="!ofOneCompany" v-model="viewMode" :options="VIEW_OPTIONS" label="Grouping" size="sm" />
        <SegmentedControl v-model="choice" :options="options" label="Status" size="sm" />
      </div>
    </template>

    <div
      v-if="store.isLoading"
      class="flex flex-col gap-2 p-3"
      role="status"
      aria-busy="true"
      aria-label="Loading projects"
      data-testid="projects-loading"
    >
      <span class="sr-only">Loading projects…</span>
      <div v-for="row in 5" :key="row" class="skeleton h-9 rounded-control" aria-hidden="true" />
    </div>

    <div v-else-if="shown.length" class="overflow-x-auto">
      <div role="table" aria-label="Projects" :style="tableStyle">
        <div role="rowgroup">
          <div
            role="row"
            class="min-h-8 border-b border-border bg-canvas text-caption text-text-subtle"
            :class="ofOneCompany ? COMPANY_PROJECTS_COLUMNS : ALL_PROJECTS_COLUMNS"
          >
            <span
              v-for="column in columns"
              :key="column.label"
              role="columnheader"
              :aria-sort="columnSortState(column.key)"
              class="flex"
              :class="column.classes"
            >
              <SortKey
                v-if="column.key"
                :label="column.label"
                :active="sort.key === column.key"
                :ascending="runsAscending(column.key)"
                :data-testid="`sort-${column.key}`"
                @click="pressSort(column.key)"
              />
              <template v-else>{{ column.label }}</template>
            </span>
            <span v-if="!ofOneCompany" role="columnheader">
              <span class="sr-only">Actions</span>
            </span>
          </div>
        </div>

        <Transition name="projects-view" mode="out-in">
          <TransitionGroup v-if="grouped" key="grouped" tag="div" role="presentation" name="project-list" data-testid="projects-grouped-body">
            <div
              v-for="group in groups"
              :key="group.company.id"
              role="rowgroup"
              :aria-label="group.company.name"
              class="border-t border-border-strong first:border-t-0"
              data-testid="company-band"
            >
              <ProjectsCompanyHeader
                :group="group"
                :open="!isCollapsed(group.company.id)"
                @toggle="toggleCompany(group.company.id)"
              />
              <Transition name="company-band">
                <TransitionGroup
                  v-if="!isCollapsed(group.company.id)"
                  tag="div"
                  role="presentation"
                  name="project-list"
                  data-testid="company-band-rows"
                >
                  <ProjectsTableRow
                    v-for="one in group.projects"
                    :key="one.project.id"
                    :figures="one"
                    :of-one-company="false"
                    grouped
                    :show-status="choice === 'ALL'"
                    @delete="$emit('delete', one.project)"
                  />
                </TransitionGroup>
              </Transition>
            </div>
          </TransitionGroup>

          <TransitionGroup v-else key="flat" tag="div" role="rowgroup" name="project-list" data-testid="projects-flat-body">
            <ProjectsTableRow
              v-for="one in shown"
              :key="one.project.id"
              :figures="one"
              :of-one-company="ofOneCompany"
              :company-logo-version="companyLogos.get(one.project.companyId) ?? null"
              :show-status="choice === 'ALL'"
              @delete="$emit('delete', one.project)"
            />
          </TransitionGroup>
        </Transition>
      </div>
    </div>

    <div v-else class="flex flex-col items-center gap-2.5 px-5 py-9 text-center text-text-subtle" data-testid="projects-empty">
      <template v-if="figures.length">
        <h3 class="text-title font-semibold text-text">No {{ choiceName }}project</h3>
        <p>Pick another status.</p>
        <AppButton variant="ghost" size="sm" data-testid="reset-status-filter" @click="choice = 'ALL'">Show all</AppButton>
      </template>
      <template v-else>
        <h3 class="text-title font-semibold text-text">No project yet</h3>
        <p>{{ ofOneCompany ? "A project holds this company's work." : 'Create a project under a company to start tracking work.' }}</p>
        <AppButton size="sm" data-testid="empty-new-project" @click="$emit('newProject')">+ New project</AppButton>
      </template>
    </div>
  </PaneBlock>
</template>
