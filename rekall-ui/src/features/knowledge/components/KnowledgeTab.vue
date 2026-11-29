<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import AppConfirm from '@/components/ui/AppConfirm.vue'
import type { SelectOption } from '@/components/ui/AppSelect.vue'
import EntryColumn from '@/features/knowledge/components/EntryColumn.vue'
import EntryLedger from '@/features/knowledge/components/EntryLedger.vue'
import KnowledgeFirstRun from '@/features/knowledge/components/KnowledgeFirstRun.vue'
import KnowledgeHistory from '@/features/knowledge/components/KnowledgeHistory.vue'
import KnowledgeRail from '@/features/knowledge/components/KnowledgeRail.vue'
import ProjectComponentComposer from '@/features/project/components/ProjectComponentComposer.vue'
import ProjectComponentPane from '@/features/project/components/ProjectComponentPane.vue'
import ProjectSectionPane from '@/features/project/components/ProjectSectionPane.vue'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { useConnectionsStore } from '@/features/connection/store/connections.store'
import { useKnowledgeSessions } from '@/features/knowledge/composables/useKnowledgeSessions'
import { useKnowledgeStream } from '@/features/knowledge/composables/useKnowledgeStream'
import { versionEntryOf } from '@/features/knowledge/lib/comparison'
import { knowledgePath } from '@/features/knowledge/lib/knowledge-address'
import { useKnowledgeCoverageStore } from '@/features/knowledge/store/coverage.store'
import { useKnowledgeEntriesStore } from '@/features/knowledge/store/entries.store'
import { useKnowledgeVersionsStore } from '@/features/knowledge/store/versions.store'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import { useProjectComponentActions } from '@/features/project/composables/useProjectComponentActions'
import { useProjectComponentStream } from '@/features/project/composables/useProjectComponentStream'
import { useProjectSectionActions } from '@/features/project/composables/useProjectSectionActions'
import { useProjectSectionStream } from '@/features/project/composables/useProjectSectionStream'
import { useProjectComponentsStore } from '@/features/project/store/projectComponents.store'
import { useProjectSectionsStore } from '@/features/project/store/projectSections.store'
import type { Project } from '@/features/catalog/model/catalog'
import type { KnowledgeAddress } from '@/features/knowledge/model/knowledge-address'
import type { PageState, RecordState } from '@/features/knowledge/model/version'
import type { ProjectComponentInput } from '@/features/project/model/project-component'
import type { ProjectSection } from '@/features/project/model/project-section'

/** The project's knowledge base: its index beside the one thing the address names, a page, a component, the entries or a history. */
const props = defineProps<{ project: Project; address: KnowledgeAddress }>()

const router = useRouter()
const sectionsStore = useProjectSectionsStore()
const componentsStore = useProjectComponentsStore()
const entriesStore = useKnowledgeEntriesStore()
const coverageStore = useKnowledgeCoverageStore()
const versionsStore = useKnowledgeVersionsStore()
const connectionsStore = useConnectionsStore()
const terminals = useTerminalStore()
const { run } = useAsyncAction()

function show(address: KnowledgeAddress): void {
  void router.push(knowledgePath(props.project.id, address))
}

const pageActions = useProjectSectionActions(
  () => props.project.id,
  (id) => show(id ? { view: 'page', pageId: id, history: false } : { view: 'first' })
)
const componentActions = useProjectComponentActions(
  () => props.project.id,
  (id) => show(id ? { view: 'component', componentId: id, history: false } : { view: 'first' })
)
const sessions = useKnowledgeSessions(() => props.project)
const { sections, contexts, pages: referencePages, creating: creatingPage, replacing, deletingContext } = pageActions
const { components, creating: creatingComponent } = componentActions
const { refusal: sessionRefusal, scanSession, launching } = sessions

const rail = ref<InstanceType<typeof KnowledgeRail> | null>(null)
const fileInput = ref<HTMLInputElement | null>(null)
const replaceTarget = ref<ProjectSection | null>(null)
const composing = ref(false)

const entries = computed(() => entriesStore.entriesOf(props.project.id))
const component = computed(() => {
  const address = props.address
  return address.view === 'component' ? (components.value.find((candidate) => candidate.id === address.componentId) ?? null) : null
})
const page = computed(() => {
  const address = props.address
  if (address.view === 'places' || component.value) return null
  const named = address.view === 'page' ? sections.value.find((section) => section.id === address.pageId) : undefined
  return named ?? sections.value[0] ?? null
})
const record = computed(() => component.value ?? page.value)
const historyShown = computed(() => 'history' in props.address && props.address.history)
const pageEntries = computed(() => (page.value ? entriesStore.entriesOnPage(props.project.id, page.value.id) : []))
const pageOptions = computed<readonly SelectOption[]>(() => sections.value.map((section) => ({ value: section.id, label: section.title })))
const connectionOptions = computed<readonly SelectOption[]>(() =>
  connectionsStore.projectConnectionsOf(props.project.id).map((binding) => ({ value: binding.id, label: binding.label }))
)
const historyState = computed<RecordState | null>(() => (component.value ? componentState() : page.value ? pageState(page.value) : null))
const historyName = computed(() => component.value?.name ?? page.value?.title ?? '')
const recordPath = computed(() =>
  component.value
    ? knowledgePath(props.project.id, { view: 'component', componentId: component.value.id, history: false })
    : page.value
      ? knowledgePath(props.project.id, { view: 'page', pageId: page.value.id, history: false })
      : knowledgePath(props.project.id)
)

function pageState(section: ProjectSection): PageState {
  return {
    subject: 'PAGE',
    title: section.title,
    area: contexts.value.find((context) => context.id === section.contextId)?.title ?? '',
    body: section.bodyMarkdown,
    entries: pageEntries.value.map(versionEntryOf)
  }
}

function componentState(): RecordState | null {
  const shown = component.value
  if (!shown) return null
  return { subject: 'COMPONENT', name: shown.name, folder: shown.folder, summary: shown.summary, description: shown.description }
}

function chooseFile(target: ProjectSection | null): void {
  replaceTarget.value = target
  fileInput.value?.click()
}

async function fileChosen(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (file) await pageActions.takeFile(file, replaceTarget.value)
}

async function addComponent(input: ProjectComponentInput): Promise<void> {
  if (await componentActions.add(input)) composing.value = false
}

async function reloadRecords(): Promise<void> {
  const id = props.project.id
  await run(() => Promise.all([sectionsStore.load(id), componentsStore.load(id), entriesStore.load(id)]))
}

useProjectSectionStream((event) => {
  void run(() => Promise.all([entriesStore.applyEvent(event.projectId), versionsStore.applyEvent(event.projectId)]))
})
useProjectComponentStream((event) => void run(() => versionsStore.applyEvent(event.projectId)))
useKnowledgeStream((projectId) => {
  void run(() => Promise.all([coverageStore.applyEvent(projectId), versionsStore.applyEvent(projectId), terminals.load()]))
})

watch(
  () => props.project.id,
  (id) => {
    composing.value = false
    void run(() => entriesStore.load(id))
    void run(() => coverageStore.load(id))
  },
  { immediate: true }
)

watch(
  () => props.address,
  () => {
    composing.value = false
  }
)

watch(
  () => record.value?.id ?? null,
  (recordId) => {
    if (recordId) void run(() => versionsStore.load(props.project.id, recordId))
  },
  { immediate: true }
)
</script>

<template>
  <div class="grid h-full min-h-0 grid-cols-[232px_minmax(0,1fr)] gap-4 xl:grid-cols-[264px_minmax(0,1fr)]" data-testid="knowledge-tab">
    <KnowledgeRail
      ref="rail"
      :places-path="knowledgePath(project.id, { view: 'places' })"
      :places-shown="address.view === 'places'"
      :entry-count="entries.length"
      :contexts="contexts"
      :sections="sections"
      :selected-page-id="composing ? null : (page?.id ?? null)"
      :loading-pages="sectionsStore.isLoading(project.id)"
      :creating-page="creatingPage"
      :components="components"
      :selected-component-id="composing ? null : (component?.id ?? null)"
      :loading-components="componentsStore.isLoading(project.id)"
      :coverage="coverageStore.coverageOf(project.id)"
      :scanning="scanSession !== null"
      :launching="launching"
      :session-refusal="sessionRefusal"
      @create="pageActions.create"
      @create-context="pageActions.createContext"
      @rename-context="pageActions.renameContext"
      @move-context="pageActions.moveContext"
      @delete-context="pageActions.askToDeleteContext"
      @move-page="pageActions.movePage"
      @import="chooseFile(null)"
      @add-component="composing = true"
      @scan-tasks="sessions.scanTasks"
      @show-scan-session="sessions.showScanSession"
      @restructure="sessions.restructure"
      @autoconfigure="sessions.autoconfigure"
      @scan-folder="sessions.scanFolder"
    />
    <input ref="fileInput" type="file" accept=".md,.markdown,.txt,text/markdown,text/plain" class="hidden" data-testid="section-file" @change="fileChosen" />

    <div class="min-h-0 min-w-0">
      <section
        v-if="composing"
        class="h-full min-h-0 overflow-y-auto rounded-card border border-border bg-surface p-5 shadow-[var(--shadow-raised)]"
        aria-label="New component"
      >
        <h2 class="mb-3 text-title font-semibold text-text">New component</h2>
        <div class="max-w-[560px]">
          <ProjectComponentComposer :root="project.repoFolder" :creating="creatingComponent" @submit="addComponent" @cancel="composing = false" />
        </div>
      </section>

      <EntryLedger
        v-else-if="address.view === 'places'"
        :key="`places:${project.id}`"
        :project-id="project.id"
        :entries="entries"
        :sections="sections"
        :connections="connectionOptions"
      />

      <KnowledgeHistory
        v-else-if="historyShown && record && historyState"
        :key="`history:${record.id}`"
        :project-id="project.id"
        :record-id="record.id"
        :name="historyName"
        :current="historyState"
        :back-to="recordPath"
        @restored="reloadRecords"
      />

      <ProjectComponentPane
        v-else-if="component"
        :key="component.id"
        :project="project"
        :component="component"
        :can-move-up="componentActions.canMove(component.id, 'up')"
        :can-move-down="componentActions.canMove(component.id, 'down')"
        :version-count="versionsStore.versionsOf(component.id).length"
        @move="componentActions.move(component.id, $event)"
        @delete="componentActions.remove(component)"
      />

      <ProjectSectionPane
        v-else-if="page"
        :key="page.id"
        :project="project"
        :section="page"
        :contexts="contexts"
        :pages="referencePages"
        :can-move-up="pageActions.canMove(page.id, 'up')"
        :can-move-down="pageActions.canMove(page.id, 'down')"
        :entry-count="pageEntries.length"
        :version-count="versionsStore.versionsOf(page.id).length"
        @move="pageActions.move(page.id, $event)"
        @move-to-context="pageActions.movePage(page.id, $event, null)"
        @open-page="pageActions.openPageTitled"
        @delete="pageActions.remove(page)"
        @replace="chooseFile(page)"
      >
        <template #margin>
          <EntryColumn :project-id="project.id" :section-id="page.id" :entries="pageEntries" :pages="pageOptions" :connections="connectionOptions" />
        </template>
      </ProjectSectionPane>

      <div v-else-if="sectionsStore.isLoading(project.id)" class="skeleton h-full min-h-60 rounded-card" aria-hidden="true" />

      <KnowledgeFirstRun
        v-else
        :project-title="project.title"
        :coverage="coverageStore.coverageOf(project.id)"
        :scanning="scanSession !== null"
        :launching="launching"
        :session-refusal="sessionRefusal"
        @scan="sessions.scanTasks"
        @show="sessions.showScanSession"
        @new-page="rail?.startNewPage()"
        @import="chooseFile(null)"
        @autoconfigure="sessions.autoconfigure"
      />
    </div>

    <Transition name="dialog">
      <AppConfirm
        v-if="replacing"
        :title="`Replace the text of ${replacing.section.title}?`"
        body="The file's text takes the place of what is written. No history keeps it."
        :blast="`Overwrites the text of the page “${replacing.section.title}” in ${project.title}.`"
        confirm-label="Replace text"
        @cancel="replacing = null"
        @confirm="pageActions.confirmReplace"
      />
    </Transition>

    <Transition name="dialog">
      <AppConfirm
        v-if="deletingContext"
        :title="`Delete the area ${deletingContext.title}?`"
        body="The area is empty, so no page goes with it."
        :blast="`Deletes the area “${deletingContext.title}” from ${project.title}.`"
        confirm-label="Delete area"
        @cancel="deletingContext = null"
        @confirm="pageActions.confirmDeleteContext"
      />
    </Transition>
  </div>
</template>
