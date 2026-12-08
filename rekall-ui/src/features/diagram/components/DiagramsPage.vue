<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import AppCatalogHeader from '@/features/catalog/components/AppCatalogHeader.vue'
import AppButton from '@/components/ui/AppButton.vue'
import LibrarySubNav from './LibrarySubNav.vue'
import DiagramGallery from './gallery/DiagramGallery.vue'
import DiagramViewer from './viewer/DiagramViewer.vue'
import DiagramModals from './dialogs/DiagramModals.vue'
import { useDiagramWorkspace } from '@/features/diagram/composables/useDiagramWorkspace'

/**
 * The Diagrams screen: the gallery of the projects in scope, or one diagram on the whole screen.
 * New ones come from a generation, a walkthrough asked with Explain code, or an import.
 * The open diagram is `?diagram=` and a watched session `?session=`, so both survive a reload
 * and the back button returns to the gallery.
 */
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
  projectOf,
  taskOf,
  siblings,
  finished,
  reconcilingOn,
  watched,
  blast
} = workspace

const galleryScrollTop = ref(0)
const dialogProjects = computed(() => (console_.scopedProjects.length > 0 ? console_.scopedProjects : console_.projects))

onMounted(() => {
  void run(() => store.load())
  void run(() => store.loadDriftSummaries())
  void run(() => terminals.load())
})
</script>

<template>
  <div class="relative flex min-h-0 flex-1 flex-col bg-canvas">
    <Transition name="route-pane" @leave="(_element, done) => done()">
      <div v-if="!store.selectedId" key="gallery" class="flex min-h-0 flex-1 flex-col">
        <AppCatalogHeader title="Library">
          <template #actions>
            <AppButton size="sm" variant="secondary" data-testid="diagram-import-open" @click="showImport = true">Import</AppButton>
            <AppButton size="sm" variant="secondary" data-testid="diagram-explain-open" @click="showExplain = true">
              <svg viewBox="0 0 16 16" class="size-3.5" fill="currentColor" aria-hidden="true"><path d="M5 3.3v9.4c0 .5.5.8.9.5l7-4.7c.4-.3.4-.8 0-1.1l-7-4.6c-.4-.3-.9 0-.9.5Z" /></svg>
              Explain code
            </AppButton>
            <AppButton size="sm" variant="primary" data-testid="diagram-generate-open" @click="showGenerate = true">
              <svg viewBox="0 0 16 16" class="size-3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2.2 9.5 6.5 13.8 8 9.5 9.5 8 13.8 6.5 9.5 2.2 8 6.5 6.5Z" /></svg>
              Generate
            </AppButton>
          </template>
        </AppCatalogHeader>
        <div class="page-column pt-4"><LibrarySubNav active="diagrams" /></div>
        <DiagramGallery
          :summaries="store.summaries"
          :projects="console_.scopedProjects"
          :tasks="console_.tasks"
          :pending="store.pending"
          :ended-terminals="finished"
          :arrived-id="store.arrivedId"
          :drift="store.driftById"
          :loaded="store.loaded"
          :saved-scroll-top="galleryScrollTop"
          :focus-diagram-id="returnFocusId"
          @scroll-change="galleryScrollTop = $event"
          @open="workspace.show"
          @generate="showGenerate = true"
          @import="showImport = true"
          @watch="workspace.watchGeneration"
          @dismiss="store.dismissPending"
        />
      </div>

      <main v-else key="viewer" class="relative flex min-h-0 flex-1" aria-label="Diagram">
        <Transition name="route-pane" @leave="(_element, done) => done()">
          <DiagramViewer
            v-if="diagram"
            :key="diagram.id"
            :diagram="diagram"
            :siblings="siblings"
            :project-anchor="projectOf ? `project:${projectOf.label}` : null"
            :task-anchor="taskOf ? `task:${taskOf.code}` : null"
            :drift="store.currentDrift"
            :reconciling-on="reconcilingOn"
            :relinking="relinking"
            :relink-refusal="store.relinkRefusals[diagram.id] ?? null"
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
      :projects="dialogProjects"
      :tasks="console_.tasks"
      :initial-project-id="diagram?.projectId ?? console_.scopedProject?.id ?? null"
      :initial-task-id="diagram?.taskId ?? null"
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
