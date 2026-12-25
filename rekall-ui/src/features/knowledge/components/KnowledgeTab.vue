<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { onBeforeRouteUpdate, useRouter } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import AppConfirm from '@/components/ui/AppConfirm.vue'
import AppEmptyState from '@/components/ui/AppEmptyState.vue'
import type { SelectOption } from '@/components/ui/AppSelect.vue'
import EntryColumn from '@/features/knowledge/components/EntryColumn.vue'
import EntryLedger from '@/features/knowledge/components/EntryLedger.vue'
import ChangesPane from '@/features/knowledge/components/ChangesPane.vue'
import DiscussKey from '@/features/knowledge/components/DiscussKey.vue'
import KnowledgeDiscussion from '@/features/knowledge/components/KnowledgeDiscussion.vue'
import SessionDrawer from '@/features/claude/components/SessionDrawer.vue'
import KnowledgeFirstRun from '@/features/knowledge/components/KnowledgeFirstRun.vue'
import KnowledgeHistory from '@/features/knowledge/components/KnowledgeHistory.vue'
import KnowledgeRail from '@/features/knowledge/components/KnowledgeRail.vue'
import PageChangeNotice from '@/features/knowledge/components/PageChangeNotice.vue'
import RunNotice from '@/features/knowledge/components/RunNotice.vue'
import WrapupReturnBar from '@/features/knowledge/components/WrapupReturnBar.vue'
import ProjectComponentComposer from '@/features/project/components/ProjectComponentComposer.vue'
import ProjectComponentPane from '@/features/project/components/ProjectComponentPane.vue'
import ProjectSectionPane from '@/features/project/components/ProjectSectionPane.vue'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { useConnectionsStore } from '@/features/connection/store/connections.store'
import { useKnowledgeDiscussion } from '@/features/knowledge/composables/useKnowledgeDiscussion'
import { useKnowledgeSessions } from '@/features/knowledge/composables/useKnowledgeSessions'
import { useRunDecisions } from '@/features/knowledge/composables/useRunDecisions'
import { useKnowledgeStream } from '@/features/knowledge/composables/useKnowledgeStream'
import { pageChangeOf } from '@/features/knowledge/lib/change-words'
import { versionEntryOf } from '@/features/knowledge/lib/comparison'
import { knowledgePath } from '@/features/knowledge/lib/knowledge-address'
import { pageTargetOf, subjectOf, submittedChangeOf, type DiscussionAccess } from '@/features/knowledge/lib/page-discussion'
import { sessionCarriedTo } from '@/features/knowledge/lib/watched-session'
import { runChangeOfPage, trialCountOf } from '@/features/knowledge/lib/restructure-runs'
import { useKnowledgeChangesStore } from '@/features/knowledge/store/changes.store'
import { useKnowledgeCoverageStore } from '@/features/knowledge/store/coverage.store'
import { useKnowledgeEntriesStore } from '@/features/knowledge/store/entries.store'
import { useKnowledgeRunsStore } from '@/features/knowledge/store/runs.store'
import { useKnowledgeVersionsStore } from '@/features/knowledge/store/versions.store'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import { useWatchedSession } from '@/features/claude/composables/useWatchedSession'
import { useProjectComponentActions } from '@/features/project/composables/useProjectComponentActions'
import { useProjectComponentStream } from '@/features/project/composables/useProjectComponentStream'
import { useProjectSectionActions } from '@/features/project/composables/useProjectSectionActions'
import { useProjectSectionStream } from '@/features/project/composables/useProjectSectionStream'
import { useProjectComponentsStore } from '@/features/project/store/projectComponents.store'
import { useProjectSectionsStore } from '@/features/project/store/projectSections.store'
import { useTalkStore } from '@/features/talk/store/talk.store'
import { useConsoleStore } from '@/stores/console.store'
import type { Project } from '@/features/catalog/model/catalog'
import type { CurrentKnowledge } from '@/features/knowledge/lib/change-detail'
import type { KnowledgeAddress } from '@/features/knowledge/model/knowledge-address'
import type { PageState, RecordState } from '@/features/knowledge/model/version'
import type { ProjectComponentInput } from '@/features/project/model/project-component'
import type { ProjectSection } from '@/features/project/model/project-section'
import type { TalkSubject } from '@/features/talk/model/talk'
import type { ProjectSectionId } from '@/model/branded'

/** The project's knowledge base: its index beside the one thing the address names, a page, a component, the entries, the waiting changes or a history. */
const props = defineProps<{ project: Project; address: KnowledgeAddress }>()

/** `amber` says whether the tab shows a key that asks to be pressed, so the waiting count stays quiet. */
const emit = defineEmits<{ amber: [held: boolean] }>()

const router = useRouter()
const sectionsStore = useProjectSectionsStore()
const componentsStore = useProjectComponentsStore()
const entriesStore = useKnowledgeEntriesStore()
const coverageStore = useKnowledgeCoverageStore()
const versionsStore = useKnowledgeVersionsStore()
const changesStore = useKnowledgeChangesStore()
const runsStore = useKnowledgeRunsStore()
const consoleStore = useConsoleStore()
const connectionsStore = useConnectionsStore()
const terminals = useTerminalStore()
const talk = useTalkStore()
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
const discussion = useKnowledgeDiscussion(() => props.project)
const { watched, watchSession, stopWatched } = useWatchedSession()
onBeforeRouteUpdate((to, from) => {
  const session = sessionCarriedTo(from, to, (id) => discussion.live.value?.id !== id)
  return session ? { path: to.path, query: { ...to.query, session }, hash: to.hash } : true
})
const { sections, contexts, pages: referencePages, creating: creatingPage, replacing, deletingContext } = pageActions
const { components, creating: creatingComponent } = componentActions
const { refusal: sessionRefusal, scanSession, launching } = sessions

const tab = ref<HTMLElement | null>(null)
const rail = ref<InstanceType<typeof KnowledgeRail> | null>(null)
const fileInput = ref<HTMLInputElement | null>(null)
const replaceTarget = ref<ProjectSection | null>(null)
const composing = ref(false)
const entryFormOpen = ref(false)

const talkSubject = computed<TalkSubject>(() => ({ kind: 'knowledge', projectId: props.project.id }))
const entries = computed(() => entriesStore.entriesOf(props.project.id))
const component = computed(() => {
  const address = props.address
  return address.view === 'component' ? (components.value.find((candidate) => candidate.id === address.componentId) ?? null) : null
})
const page = computed(() => {
  const address = props.address
  if (address.view === 'places' || address.view === 'changes' || address.view === 'restructures' || component.value) return null
  const named = address.view === 'page' ? sections.value.find((section) => section.id === address.pageId) : undefined
  return named ?? sections.value[0] ?? null
})
const record = computed(() => component.value ?? page.value)
const historyShown = computed(() => 'history' in props.address && props.address.history)
const markedEntryId = computed(() => (props.address.view === 'page' ? (props.address.entryId ?? null) : null))
const pending = computed(() => changesStore.changesOf(props.project.id)?.pending ?? [])
const changedPageIds = computed<ReadonlySet<ProjectSectionId>>(
  () => new Set(sections.value.filter((section) => pageChangeOf(pending.value, section.title)).map((section) => section.id))
)
const pageChange = computed(() => (page.value ? pageChangeOf(pending.value, page.value.title) : null))
const discussionAccess = computed<DiscussionAccess>(() => ({
  live: discussion.live.value?.discussion ?? null,
  refusal: discussion.refusal.value,
  launching: discussion.launching.value
}))
const pageDiscussionRefusal = computed(() => {
  if (discussion.refusal.value) return discussion.refusal.value
  const held = page.value && !discussion.isLiveOn(pageTargetOf(page.value)) && pageChange.value
  return held ? 'A change already waits for this page: talk it over from Changes.' : null
})
const discussionSubject = computed(() =>
  discussion.shown.value?.discussion
    ? subjectOf(discussion.shown.value.discussion, {
        pages: sections.value.map((section) => ({
          id: section.id,
          title: section.title,
          area: contexts.value.find((context) => context.id === section.contextId)?.title ?? ''
        })),
        changes: [...pending.value, ...(changesStore.changesOf(props.project.id)?.settled ?? [])]
      })
    : null
)
const discussionReview = computed(() => {
  const session = discussion.shown.value
  const target = session?.discussion
  if (!session || !target) return null
  const title = target.kind === 'page' ? (sections.value.find((section) => section.id === target.id)?.title ?? null) : null
  const changeId = submittedChangeOf(session, pending.value, title)
  return changeId ? knowledgePath(props.project.id, { view: 'changes', changeId }) : null
})
const discussionBack = computed(() => (discussion.shown.value?.discussion?.kind === 'change' ? 'Back to change' : 'Back to page'))
const runs = computed(() => runsStore.runsFor(props.project.id))
const changesShown = computed(() => props.address.view === 'changes' || props.address.view === 'restructures')
const trialPageIds = computed<ReadonlySet<ProjectSectionId>>(
  () =>
    new Set(
      sections.value
        .filter((section) => runChangeOfPage(runs.value, section.title)?.status === 'ON_TRIAL')
        .map((section) => section.id)
    )
)
const pageRunChange = computed(() => (page.value ? runChangeOfPage(runs.value, page.value.title) : null))
const currentKnowledge = computed<CurrentKnowledge>(() => ({
  sections: sections.value,
  contexts: contexts.value,
  entries: entries.value,
  components: components.value,
  blueprint: props.project.blueprintMarkdown ?? ''
}))
const firstRunShown = computed(
  () =>
    props.address.view !== 'places' && !changesShown.value && !record.value && sectionsStore.isLoaded(props.project.id)
)
const holdsAmber = computed(
  () => changesShown.value || historyShown.value || composing.value || entryFormOpen.value || firstRunShown.value
)
const pageEntries = computed(() => (page.value ? entriesStore.entriesOnPage(props.project.id, page.value.id) : []))
const pageOptions = computed<readonly SelectOption[]>(() => sections.value.map((section) => ({ value: section.id, label: section.title })))
const projectConnections = computed(() =>
  connectionsStore.isProjectLoaded(props.project.id) ? connectionsStore.projectConnectionsOf(props.project.id) : null
)
const connectionOptions = computed<readonly SelectOption[]>(() =>
  (projectConnections.value ?? []).map((binding) => ({ value: binding.id, label: binding.label }))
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

async function hideDiscussion(): Promise<void> {
  discussion.hide()
  await nextTick()
  tab.value?.querySelector<HTMLElement>('[data-testid="discuss-key"]')?.focus()
}

async function discussPage(savedAfterSettling: () => Promise<boolean>): Promise<void> {
  const shown = page.value
  if (!shown) return
  const target = pageTargetOf(shown)
  if (discussion.isLiveOn(target)) discussion.showLive()
  else if (await savedAfterSettling()) await discussion.discuss(target)
}

async function reloadRecords(): Promise<void> {
  const id = props.project.id
  await run(() => Promise.all([sectionsStore.load(id), componentsStore.load(id), entriesStore.load(id)]))
}

/** An accepted or restored change may have rewritten any record, the blueprint included. */
async function reloadKnowledge(): Promise<void> {
  await reloadRecords()
  await run(() => consoleStore.refreshProjects())
}

const pageRunDecisions = useRunDecisions(() => props.project.id, reloadKnowledge)

useProjectSectionStream((event) => {
  const id = event.projectId
  void run(() => Promise.all([entriesStore.applyEvent(id), versionsStore.applyEvent(id), changesStore.refresh(id)]))
})
useProjectComponentStream((event) => {
  void run(() => Promise.all([versionsStore.applyEvent(event.projectId), changesStore.refresh(event.projectId)]))
})
useKnowledgeStream((id) => {
  void run(() =>
    Promise.all([coverageStore.applyEvent(id), versionsStore.applyEvent(id), changesStore.refresh(id), terminals.load()])
  )
})

watch(
  () => props.project.id,
  (id) => {
    composing.value = false
    void run(() => entriesStore.load(id))
    void run(() => coverageStore.load(id))
    void run(() => changesStore.load(id))
  },
  { immediate: true }
)

watch(holdsAmber, (held) => emit('amber', held), { immediate: true })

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
  <div ref="tab" class="relative h-full min-h-0 [container:knowledge_beside/inline-size]" data-testid="knowledge-tab">
  <div
    class="grid h-full min-h-0 grid-cols-[232px_minmax(0,1fr)] gap-4 xl:grid-cols-[264px_minmax(0,1fr)]"
    :class="discussion.shown.value ? '@min-[72rem]/knowledge:grid-cols-[232px_minmax(0,1fr)_minmax(0,0.9fr)] @min-[72rem]/knowledge:xl:grid-cols-[264px_minmax(0,1fr)_minmax(0,0.9fr)]' : ''"
  >
    <KnowledgeRail
      ref="rail"
      :places-path="knowledgePath(project.id, { view: 'places' })"
      :places-shown="address.view === 'places'"
      :entry-count="entries.length"
      :changes-path="knowledgePath(project.id, { view: 'changes', changeId: null })"
      :changes-shown="changesShown"
      :waiting-count="changesStore.pendingCountOf(project.id)"
      :changes-loaded="changesStore.changesOf(project.id) !== null"
      :on-trial-count="trialCountOf(runs)"
      :trial-page-ids="trialPageIds"
      :changed-page-ids="changedPageIds"
      :contexts="contexts"
      :sections="sections"
      :selected-page-id="composing ? null : (page?.id ?? null)"
      :loading-pages="sectionsStore.isLoading(project.id)"
      :creating-page="creatingPage"
      :components="components"
      :project-folder="project.repoFolder"
      :selected-component-id="composing ? null : (component?.id ?? null)"
      :loading-components="componentsStore.isLoading(project.id)"
      :talk-subject="talkSubject"
      :coverage="coverageStore.coverageOf(project.id)"
      :scanning="scanSession !== null"
      :launching="launching"
      :session-refusal="sessionRefusal"
      :reviews-writes="project.reviewSessionWrites"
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

    <div class="flex min-h-0 min-w-0 flex-col gap-2.5">
      <WrapupReturnBar />
      <div class="min-h-0 flex-1">
        <Transition name="route-pane" @leave="(_element, done) => done()">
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
            @editing="entryFormOpen = $event"
          />

          <ChangesPane
            v-else-if="address.view === 'changes' || address.view === 'restructures'"
            :key="`changes:${project.id}`"
            :project-id="project.id"
            :tab="address.view === 'changes' ? 'waiting' : 'restructures'"
            :open-id="address.view === 'changes' ? address.changeId : null"
            :run-id="address.view === 'restructures' ? address.runId : null"
            :current="currentKnowledge"
            :discussion="discussionAccess"
            @applied="reloadKnowledge"
            @discuss="discussion.discuss"
            @show-discussion="discussion.showLive"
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
            :connections="projectConnections"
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
            <template #tools="{ savedAfterSettling }">
              <DiscussKey
                :open="discussion.isLiveOn(pageTargetOf(page))"
                :busy="discussion.launching.value"
                :refusal="pageDiscussionRefusal"
                :primary="!pageChange && !discussion.shown.value && !talk.isAbout(talkSubject)"
                @press="discussPage(savedAfterSettling)"
              />
            </template>
            <template #notice>
              <PageChangeNotice
                v-if="pageChange"
                :change="pageChange"
                :to="knowledgePath(project.id, { view: 'changes', changeId: pageChange.id })"
              />
              <RunNotice
                v-if="pageRunChange && pageRunChange.runId"
                :change="pageRunChange"
                :to="knowledgePath(project.id, { view: 'restructures', runId: pageRunChange.runId })"
                :busy="pageRunDecisions.deciding.value"
                @keep="pageRunDecisions.moveChange(pageRunChange, 'keep')"
                @revert="pageRunDecisions.moveChange(pageRunChange, 'revert')"
              />
            </template>
            <template #margin>
              <EntryColumn
                :project-id="project.id"
                :section-id="page.id"
                :entries="pageEntries"
                :marked-id="markedEntryId"
                :pages="pageOptions"
                :connections="connectionOptions"
                @editing="entryFormOpen = $event"
              />
            </template>
          </ProjectSectionPane>

          <div
            v-else-if="!sectionsStore.isLoaded(project.id) && sectionsStore.isLoading(project.id)"
            class="skeleton h-full min-h-60 rounded-card"
            aria-hidden="true"
          />

          <AppEmptyState
            v-else-if="!sectionsStore.isLoaded(project.id)"
            title="Knowledge pages did not load"
            description="Check that Rekall is running, then try again."
          >
            <AppButton size="sm" @click="run(() => sectionsStore.load(project.id))">Retry</AppButton>
          </AppEmptyState>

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
        </Transition>
      </div>
    </div>

    <Transition name="fade-quick">
      <div
        v-if="discussion.shown.value"
        :key="discussion.shown.value.id"
        class="absolute inset-0 z-(--z-overlay) min-h-0 bg-canvas @min-[72rem]/knowledge:static @min-[72rem]/knowledge:z-auto @min-[72rem]/knowledge:bg-transparent"
      >
        <KnowledgeDiscussion
          :session="discussion.shown.value"
          :subject="discussionSubject"
          :review-path="discussionReview"
          :back-label="discussionBack"
          @hide="hideDiscussion"
        />
      </div>
    </Transition>
  </div>

    <Transition name="fade-quick">
      <SessionDrawer v-if="watched && !watched.discussion" :key="watched.id" :terminal="watched" @close="watchSession(null)" @stop="stopWatched" />
    </Transition>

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
