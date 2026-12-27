<script setup lang="ts">
import { computed, defineAsyncComponent, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import ConsoleHeader from '@/components/console/ConsoleHeader.vue'
import ProjectScopeMeta from '@/features/catalog/components/ProjectScopeMeta.vue'
import ScopeBar from '@/features/catalog/components/ScopeBar.vue'
import ScopeSwitcher from '@/features/catalog/components/ScopeSwitcher.vue'
import SubNav from '@/components/ui/SubNav.vue'
import type { SubNavItem } from '@/components/ui/SubNav.vue'
import RecordDialog from '@/features/catalog/components/RecordDialog.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppEmptyState from '@/components/ui/AppEmptyState.vue'
import { useKnowledgeChangesStore } from '@/features/knowledge/store/changes.store'
import { useDeploymentGraphsStore } from '@/features/graph/store/deploymentGraphs.store'
import { useDiagramStore } from '@/features/diagram/store/diagram.store'
import { useConsoleStore } from '@/stores/console.store'
import { useProjectSectionsStore } from '@/features/project/store/projectSections.store'
import { useProjectComponentsStore } from '@/features/project/store/projectComponents.store'
import { useConnectionsStore } from '@/features/connection/store/connections.store'
import { useProjectPrinciplesStore } from '@/features/principles/store/projectPrinciples.store'
import { usePrincipleStream } from '@/features/principles/composables/usePrincipleStream'
import { useConnectionStream } from '@/features/connection/composables/useConnectionStream'
import { useProjectComponentStream } from '@/features/project/composables/useProjectComponentStream'
import { useProjectSectionStream } from '@/features/project/composables/useProjectSectionStream'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { useRecentProjectsStore } from '@/features/catalog/store/recentProjects.store'
import { useTaskEditor } from '@/features/catalog/composables/useTaskEditor'
import { useProjectTasksStore } from '@/features/project/store/projectTasks.store'
import type { ScopeTarget } from '@/features/catalog/model/scope-target'
import { asProjectId } from '@/model/branded'
import { knowledgeAddressOf } from '@/features/knowledge/lib/knowledge-address'
import { PROJECT_TABS, PROJECT_TAB_LABEL, projectTabOf, type ProjectTab } from '@/features/project/model/project-page'
import type { BlueprintState } from '@/features/knowledge/model/version'
import type { DeploymentGraphId } from '@/model/branded'

const ProjectDiagramsTab = defineAsyncComponent(() => import('@/features/project/components/ProjectDiagramsTab.vue'))
const ProjectTasksSection = defineAsyncComponent(() => import('@/features/project/components/ProjectTasksSection.vue'))
const ProjectBlueprintPage = defineAsyncComponent(() => import('@/features/project/components/ProjectBlueprintPage.vue'))
const KnowledgeHistory = defineAsyncComponent(() => import('@/features/knowledge/components/KnowledgeHistory.vue'))
const KnowledgeTab = defineAsyncComponent(() => import('@/features/knowledge/components/KnowledgeTab.vue'))
const ProjectPrinciplesTab = defineAsyncComponent(() => import('@/features/principles/components/ProjectPrinciplesTab.vue'))
const ProjectSettingsPage = defineAsyncComponent(() => import('@/features/project/components/ProjectSettingsPage.vue'))
const ProjectConnectionsPage = defineAsyncComponent(() => import('@/features/connection/components/ProjectConnectionsPage.vue'))
const ProjectGraphsPage = defineAsyncComponent(() => import('@/features/graph/components/ProjectGraphsPage.vue'))

const props = defineProps<{ id: string; tab?: string; view?: string; record?: string; sub?: string; entry?: string }>()

const store = useConsoleStore()
const route = useRoute()
const router = useRouter()
const tab = computed(() => projectTabOf(props.tab))
const diagramOpen = computed(() => tab.value === 'diagrams' && typeof route.query.diagram === 'string')

const projectId = computed(() => asProjectId(props.id))
const project = computed(() => store.projects.find((candidate) => candidate.id === projectId.value) ?? null)
const projectTasks = computed(() =>
  store.tasks.filter((task) => task.projectId === projectId.value)
)

const sectionsStore = useProjectSectionsStore()
const graphsStore = useDeploymentGraphsStore()
const diagramsStore = useDiagramStore()
const componentsStore = useProjectComponentsStore()
const connectionsStore = useConnectionsStore()
const principlesStore = useProjectPrinciplesStore()
const knowledgeChanges = useKnowledgeChangesStore()
const recentProjects = useRecentProjectsStore()
const taskList = useProjectTasksStore()
const taskEditor = useTaskEditor()
const { run } = useAsyncAction()

const knowledgeAddress = computed(() => knowledgeAddressOf(props))
const blueprintState = computed<BlueprintState>(() => ({ subject: 'BLUEPRINT', markdown: project.value?.blueprintMarkdown ?? '' }))
const graphs = computed(() => graphsStore.graphsOf(projectId.value))
const projectDiagrams = computed(() => diagramsStore.summaries.filter((summary) => summary.projectId === projectId.value))
const bindings = computed(() => connectionsStore.projectConnectionsOf(projectId.value))
const graphId = ref<DeploymentGraphId | null>(null)
const settingUpGraph = ref(false)
const knowledgeHoldsAmber = ref(false)

const tabItems = computed<SubNavItem<ProjectTab>[]>(() => {
  const missing = bindings.value.filter((binding) => !binding.credentialSetAt).length
  const counts: Partial<Record<ProjectTab, number>> = {
    tasks: projectTasks.value.length,
    knowledge: knowledgeChanges.pendingCountOf(projectId.value),
    principles: principlesStore.countOf(projectId.value),
    diagrams: projectDiagrams.value.length,
    deployment: graphs.value.length,
    connections: bindings.value.length
  }
  return PROJECT_TABS.map((id) => ({
    id,
    label: PROJECT_TAB_LABEL[id],
    to: `/projects/${props.id}/${id}`,
    ...(counts[id] ? { count: counts[id] } : {}),
    ...(id === 'connections' && missing > 0 ? { hot: true } : {}),
    ...(id === 'knowledge' && tab.value === 'knowledge' && !knowledgeHoldsAmber.value ? { hot: true } : {})
  }))
})

useProjectSectionStream((event) => void sectionsStore.applyEvent(event.projectId))
useProjectComponentStream((event) => void componentsStore.applyEvent(event.projectId))
usePrincipleStream((event) => {
  if (project.value) void principlesStore.applyEvent(event.projectId, project.value.id)
})
useConnectionStream((event) => {
  if (project.value && event.companyIds.includes(project.value.companyId)) void loadConnections()
})

async function loadConnections(): Promise<void> {
  const shown = project.value
  if (!shown) return
  await run(() => Promise.all([connectionsStore.loadProject(shown.id), connectionsStore.load()]))
}

function openGraph(id: DeploymentGraphId | null): void {
  graphId.value = id
  settingUpGraph.value = false
}

function reloadProjects(): void {
  void run(() => store.refreshProjects())
}

function leaveDeletedProject(): void {
  void router.push('/projects')
}

function openProject(target: ScopeTarget): void {
  void router.push(`/projects/${target.projectId}/${tab.value}`)
}

watch(
  () => project.value?.id ?? null,
  () => {
    taskList.focusProject(project.value?.id ?? null)
    graphId.value = null
    settingUpGraph.value = false
    if (!project.value) return
    const id = project.value.id
    recentProjects.remember(id)
    void run(() => sectionsStore.load(id))
    void run(() => graphsStore.load(id))
    if (!diagramsStore.loaded) void run(() => diagramsStore.load())
    void run(() => componentsStore.load(id))
    void run(() => principlesStore.load(id))
    void loadConnections()
  },
  { immediate: true }
)

onBeforeUnmount(() => taskList.focusProject(null))

watch([graphs, tab], () => {
  if (tab.value !== 'deployment') return
  if (!graphs.value.some((graph) => graph.id === graphId.value)) graphId.value = graphs.value[0]?.id ?? null
})
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col bg-canvas" :class="{ 'page-scroll': !diagramOpen }">
    <template v-if="!store.isLoading && !project">
      <ConsoleHeader />
      <div class="page-column py-6">
        <AppEmptyState title="No project here" description="It may have been deleted, or the link is stale.">
          <RouterLink to="/projects"><AppButton variant="secondary" size="sm">Back to projects</AppButton></RouterLink>
        </AppEmptyState>
      </div>
    </template>

    <template v-else-if="!project">
      <ConsoleHeader />
      <div class="page-column flex flex-col gap-4 py-6" aria-hidden="true">
        <div class="skeleton h-32 rounded-card" />
        <div class="skeleton h-64 rounded-card" />
      </div>
    </template>

    <template v-else>
      <ConsoleHeader :anchor="project.anchor" />

      <div
        class="flex min-h-0 flex-1 flex-col"
        :class="diagramOpen ? 'relative' : 'page-column min-h-[540px] basis-0'"
        data-testid="project-workspace"
      >
        <template v-if="!diagramOpen">
          <ScopeBar>
            <template #switcher>
              <ScopeSwitcher :company-id="project.companyId" :project-id="project.id" @select="openProject" />
            </template>
            <template #meta>
              <Transition name="route-pane" @leave="(_element, done) => done()">
                <div :key="project.id" class="flex min-w-0 items-center gap-2.5">
                  <ProjectScopeMeta :project="project" />
                </div>
              </Transition>
            </template>
          </ScopeBar>
          <SubNav class="mt-3 shrink-0" :model-value="tab" :items="tabItems" label="Project pages" />
        </template>
        <div
          class="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)]"
          :class="{ 'py-4': !diagramOpen }"
        >
          <Transition name="fade-quick" mode="out-in">
            <ProjectTasksSection v-if="tab === 'tasks'" key="tasks" />
            <KnowledgeHistory
              v-else-if="tab === 'blueprint' && view === 'history'"
              key="blueprint-history"
              :project-id="project.id"
              :record-id="project.id"
              name="Blueprint"
              :current="blueprintState"
              :back-to="`/projects/${project.id}/blueprint`"
              @restored="reloadProjects"
            />
            <ProjectBlueprintPage v-else-if="tab === 'blueprint'" key="blueprint" :project="project" />
            <KnowledgeTab
              v-else-if="tab === 'knowledge'"
              key="knowledge"
              :project="project"
              :address="knowledgeAddress"
              @amber="knowledgeHoldsAmber = $event"
            />
            <ProjectPrinciplesTab
              v-else-if="tab === 'principles'"
              key="principles"
              :project="project"
            />
            <ProjectDiagramsTab v-else-if="tab === 'diagrams'" key="diagrams" :project="project" />
            <ProjectGraphsPage
              v-else-if="tab === 'deployment'"
              key="deployment"
              :project="project"
              :selected-id="settingUpGraph ? null : graphId"
              :setting-up="settingUpGraph"
              @open="openGraph"
              @setup="settingUpGraph = true"
            />
            <ProjectConnectionsPage v-else-if="tab === 'connections'" key="connections" :project="project" />
            <ProjectSettingsPage v-else key="settings" :project="project" :segment="view" @deleted="leaveDeletedProject" />
          </Transition>
        </div>
      </div>
    </template>

    <Transition name="dialog">
      <RecordDialog v-if="taskEditor.editing.value" :draft="taskEditor.editing.value" @close="taskEditor.close()" />
    </Transition>
  </div>
</template>
