<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppEmptyState from '@/components/ui/AppEmptyState.vue'
import DiagramCard from '@/features/diagram/components/gallery/DiagramCard.vue'
import GenerationCard from '@/features/diagram/components/gallery/GenerationCard.vue'
import DiagramViewer from '@/features/diagram/components/viewer/DiagramViewer.vue'
import DiagramModals from '@/features/diagram/components/dialogs/DiagramModals.vue'
import { useDiagramWorkspace } from '@/features/diagram/composables/useDiagramWorkspace'
import type { PendingGeneration } from '@/features/diagram/store/diagram.store'
import type { Project } from '@/features/catalog/model/catalog'

/**
 * The diagrams and walkthroughs of one project. Opening a card gives it the whole screen at
 * `?diagram=<id>` with a back button returning here; Explain code, Generate and Import pre-fill
 * this project, and drift is checked against the project folder when the tab opens.
 */
const props = defineProps<{ project: Project }>()

const workspace = useDiagramWorkspace()
const {
  store,
  console_,
  terminals,
  run,
  isRunning,
  relinking,
  showGenerate,
  showExplain,
  showImport,
  generating,
  importing,
  importRefusal,
  confirmingDelete,
  returnFocusId,
  diagram,
  taskOf,
  siblings,
  finished,
  reconcilingOn,
  watched,
  blast
} = workspace

const root = ref<HTMLElement | null>(null)

const ofProject = computed(() => store.summaries.filter((summary) => summary.projectId === props.project.id))
const pendingOfProject = computed(() => store.pending.filter((generation) => generation.projectId === props.project.id))
const availableProjects = computed(() =>
  console_.projects.some((candidate) => candidate.id === props.project.id)
    ? console_.projects
    : [props.project, ...console_.projects]
)
const backLabel = computed(() => `${props.project.title} · Diagrams`)
const subtitle = computed(() => {
  const count = ofProject.value.length
  if (count === 0) return 'Ask for a walkthrough of a feature or draw Mermaid sheets from the code.'
  return `${count} ${count === 1 ? 'diagram' : 'diagrams'} of this project. Drift is checked against the project folder each time this tab opens.`
})

function taskAnchorOf(taskId: string | null): string | null {
  const task = taskId ? console_.tasks.find((candidate) => candidate.id === taskId) : null
  return task ? `task:${task.code}` : null
}

function anchorsOf(generation: PendingGeneration): string {
  const task = taskAnchorOf(generation.taskId)
  return [`project:${props.project.label}`, task].filter((part): part is string => part !== null).join(' ')
}

onMounted(() => {
  void run(() => store.load())
  void run(() => terminals.load())
})

watch(
  () => props.project.id,
  (projectId) => {
    void run(() => store.loadDriftSummaries(projectId))
  },
  { immediate: true }
)

watch(
  () => store.selectedId,
  async (selected, previous) => {
    if (selected !== null || previous === null || !returnFocusId.value) return
    await nextTick()
    root.value?.querySelector<HTMLElement>(`[data-diagram-id="${returnFocusId.value}"]`)?.focus({ preventScroll: true })
  }
)
</script>

<template>
  <div ref="root" class="relative flex min-h-0 flex-1 flex-col" data-testid="project-diagrams">
    <Transition name="route-pane" @leave="(_element, done) => done()">
      <div v-if="!store.selectedId" key="gallery" class="flex flex-col gap-6 pb-8">
        <header class="flex flex-wrap items-end gap-3" data-testid="project-diagrams-header">
          <div class="min-w-[200px] flex-1">
            <h2 class="text-title font-semibold tracking-[-0.01em] text-text">Diagrams</h2>
            <p class="mt-0.5 text-small text-text-subtle">{{ subtitle }}</p>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <AppButton size="sm" variant="ghost" data-testid="project-diagram-import" @click="showImport = true">Import</AppButton>
            <AppButton size="sm" variant="secondary" data-testid="project-diagram-generate" @click="showGenerate = true">
              <svg viewBox="0 0 16 16" class="size-3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2.2 9.5 6.5 13.8 8 9.5 9.5 8 13.8 6.5 9.5 2.2 8 6.5 6.5Z" /></svg>
              Generate
            </AppButton>
            <AppButton size="sm" variant="primary" data-testid="project-diagram-explain" @click="showExplain = true">
              <svg viewBox="0 0 16 16" class="size-3.5" fill="currentColor" aria-hidden="true"><path d="M5 3.3v9.4c0 .5.5.8.9.5l7-4.7c.4-.3.4-.8 0-1.1l-7-4.6c-.4-.3-.9 0-.9.5Z" /></svg>
              Explain code
            </AppButton>
          </div>
        </header>

        <Transition name="disclosure" @leave="(_element, done) => done()">
          <section v-if="pendingOfProject.length > 0" aria-labelledby="project-diagrams-drawing">
            <h3 id="project-diagrams-drawing" class="section-label mb-3">Being drawn</h3>
            <div class="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-3">
              <GenerationCard
                v-for="generation in pendingOfProject"
                :key="generation.key"
                :generation="generation"
                :anchors="anchorsOf(generation)"
                :ended="finished.has(generation.terminalId)"
                @watch="workspace.watchGeneration(generation)"
                @dismiss="store.dismissPending(generation.key)"
              />
            </div>
          </section>
        </Transition>

        <div v-if="ofProject.length > 0" class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          <DiagramCard
            v-for="summary in ofProject"
            :key="summary.id"
            :summary="summary"
            :task-anchor="taskAnchorOf(summary.taskId)"
            :arrived="summary.id === store.arrivedId"
            :drift="store.driftById[summary.id] ?? null"
            :reconciling="store.reconciling(summary.id) !== null"
            @open="workspace.show(summary.id)"
          />
        </div>
        <div v-else-if="!store.loaded" class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4" role="status" aria-busy="true">
          <span class="sr-only">Loading the diagrams</span>
          <span v-for="index in 4" :key="index" class="skeleton h-[196px] rounded-card" />
        </div>
        <AppEmptyState
          v-else-if="pendingOfProject.length === 0"
          title="No diagram yet"
          description="A session reads this project's code and answers your question as a developer walkthrough or Mermaid diagrams."
        >
          <div class="flex flex-wrap justify-center gap-2">
            <AppButton variant="secondary" size="sm" @click="showImport = true">Import</AppButton>
            <AppButton variant="secondary" size="sm" @click="showGenerate = true">Generate</AppButton>
            <AppButton variant="secondary" size="sm" @click="showExplain = true">Explain code</AppButton>
          </div>
        </AppEmptyState>
      </div>

      <main v-else key="viewer" class="relative flex min-h-0 flex-1" aria-label="Diagram">
        <Transition name="route-pane" @leave="(_element, done) => done()">
          <DiagramViewer
            v-if="diagram"
            :key="diagram.id"
            :diagram="diagram"
            :siblings="siblings"
            :project-anchor="project.anchor"
            :task-anchor="taskOf ? `task:${taskOf.code}` : null"
            :drift="store.currentDrift"
            :reconciling-on="reconcilingOn"
            :relinking="relinking"
            :relink-refusal="store.relinkRefusals[diagram.id] ?? null"
            :back-label="backLabel"
            @back="workspace.show(null)"
            @open="workspace.show"
            @remove="confirmingDelete = true"
            @relink="workspace.relinkCurrent"
            @reconcile="workspace.reconcileCurrent"
            @watch="workspace.watchReconciling"
          />
          <div v-else key="opening" class="grid flex-1 place-items-center" role="status" aria-busy="true">
            <span class="sr-only">Opening the diagram</span>
            <span class="skeleton h-40 w-[min(520px,70%)] rounded-card" />
          </div>
        </Transition>
      </main>
    </Transition>

    <DiagramModals
      :projects="availableProjects"
      :tasks="console_.tasks"
      :initial-project-id="project.id"
      :initial-task-id="null"
      :watched="watched"
      :show-generate="showGenerate"
      :show-explain="showExplain"
      :show-import="showImport"
      :confirming-delete="confirmingDelete"
      :sending="generating || isRunning"
      :importing="importing"
      :import-refusal="importRefusal"
      :delete-blast="blast"
      @close-session="workspace.watchSession(null)"
      @stop-session="workspace.stopWatched"
      @cancel-generate="showGenerate = false"
      @generate="workspace.generate"
      @cancel-explain="showExplain = false"
      @explain="workspace.generate"
      @cancel-import="(showImport = false), (importRefusal = null)"
      @import="workspace.importDiagram"
      @cancel-delete="confirmingDelete = false"
      @confirm-delete="workspace.removeCurrent"
    />
  </div>
</template>
