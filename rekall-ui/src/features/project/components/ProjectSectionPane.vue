<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { AsyncMarkdownEditor as AppMarkdownEditor } from '@/components/ui/AsyncMarkdownEditor'
import AppModeToggle from '@/components/ui/AppModeToggle.vue'
import ExportDialog from '@/features/export/components/ExportDialog.vue'
import HistoryKey from '@/features/knowledge/components/HistoryKey.vue'
import KnowledgeConfirmBar from '@/features/knowledge/components/KnowledgeConfirmBar.vue'
import KnowledgeMoreKey from '@/features/knowledge/components/KnowledgeMoreKey.vue'
import ProjectComponentOutline from '@/features/project/components/ProjectComponentOutline.vue'
import ProjectPaneFrame from '@/features/project/components/ProjectPaneFrame.vue'
import ProjectReadingColumn from '@/features/project/components/ProjectReadingColumn.vue'
import TaskWidthMenu from '@/features/task/components/TaskWidthMenu.vue'
import { usePreferencesStore } from '@/features/settings/store/preferences.store'
import { pixelsOf } from '@/common/config/editor-height'
import { relativeTime } from '@/common/format/relative-time'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { useEditorMode } from '@/composables/useEditorMode'
import { knowledgePath } from '@/features/knowledge/lib/knowledge-address'
import { useProjectSectionsStore } from '@/features/project/store/projectSections.store'
import { jumpToHeading } from '@/features/project/lib/heading-jump'
import { outlineOf } from '@/features/project/lib/markdown-outline'
import { SECTION_BODY_MAX_CHARACTERS } from '@/features/project/lib/section-size'
import type { PopoverMenuEntry } from '@/components/ui/PopoverMenu.vue'
import type { Project } from '@/features/catalog/model/catalog'
import type { ProjectConnection } from '@/features/connection/model/connection'
import type { ExportSelection } from '@/features/export/model/project-export'
import type { ReferencePage } from '@/common/markdown/page-reference'
import type { Direction } from '@/features/project/lib/section-order'
import type { ProjectSection } from '@/features/project/model/project-section'
import type { SectionContext } from '@/features/project/model/section-context'
import type { SectionContextId } from '@/model/branded'

/**
 * One page of the knowledge base: its text, read or written and saved after a pause in typing, with
 * a margin column beside it for where to find what it describes. A key in its `tools` slot can ask
 * for the typed text to be settled first and learn whether it was saved.
 */
const props = defineProps<{
  project: Project
  section: ProjectSection
  contexts: readonly SectionContext[]
  pages: readonly ReferencePage[]
  connections: readonly ProjectConnection[] | null
  canMoveUp: boolean
  canMoveDown: boolean
  entryCount: number
  versionCount: number
}>()

const emit = defineEmits<{
  move: [direction: Direction]
  moveToContext: [id: SectionContextId]
  openPage: [title: string]
  delete: []
  replace: []
}>()

const SAVE_DELAY_MS = 700
const WRITING_INSET_PX = 32
const MOVE_TO = 'to:'

const store = useProjectSectionsStore()
const preferences = usePreferencesStore()
const { run } = useAsyncAction()

const titleDraft = ref('')
const bodyDraft = ref('')
const { mode, openFor } = useEditorMode('read')
const saveState = ref<'saved' | 'unsaved' | 'saving'>('saved')
const article = ref<HTMLElement | null>(null)
const confirmingDelete = ref(false)
const exporting = ref<ExportSelection | null>(null)
let timer: ReturnType<typeof setTimeout> | null = null

const headings = computed(() => outlineOf(bodyDraft.value))
const saveLabel = computed(() => ({ saved: 'Saved', unsaved: 'Unsaved', saving: 'Saving' })[saveState.value])
const area = computed(() => props.contexts.find((context) => context.id === props.section.contextId)?.title ?? '')
const historyPath = computed(() =>
  knowledgePath(props.section.projectId, { view: 'page', pageId: props.section.id, history: true })
)
const menuEntries = computed<readonly PopoverMenuEntry[]>(() => [
  ...props.contexts
    .filter((context) => context.id !== props.section.contextId)
    .map((context) => ({ kind: 'item' as const, id: `${MOVE_TO}${context.id}`, label: `Move to ${context.title}` })),
  { kind: 'item', id: 'up', label: 'Move up', disabled: !props.canMoveUp },
  { kind: 'item', id: 'down', label: 'Move down', disabled: !props.canMoveDown },
  { kind: 'separator' },
  { kind: 'item', id: 'replace', label: 'Replace from file' },
  { kind: 'item', id: 'export', label: 'Export' },
  { kind: 'item', id: 'delete', label: 'Delete page', tone: 'danger' },
  { kind: 'separator' },
  {
    kind: 'heading',
    label: `${bodyDraft.value.length.toLocaleString('en-US')} of ${SECTION_BODY_MAX_CHARACTERS.toLocaleString('en-US')} characters`
  }
])

function choose(id: string): void {
  if (id.startsWith(MOVE_TO)) emit('moveToContext', id.slice(MOVE_TO.length) as SectionContextId)
  else if (id === 'up' || id === 'down') emit('move', id)
  else if (id === 'replace') emit('replace')
  else if (id === 'export') void showExport()
  else confirmingDelete.value = true
}

async function showExport(): Promise<void> {
  await settle()
  exporting.value = { blueprint: false, sectionIds: [props.section.id], componentIds: [] }
}

function confirmDelete(): void {
  confirmingDelete.value = false
  emit('delete')
}

function writingHeight(paneHeight: string): string {
  return `${pixelsOf(paneHeight, 420) - WRITING_INSET_PX}px`
}

function adopt(section: ProjectSection): void {
  titleDraft.value = section.title
  bodyDraft.value = section.bodyMarkdown
}

function schedule(): void {
  saveState.value = 'unsaved'
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => void save(), SAVE_DELAY_MS)
}

let writing: Promise<void> | null = null

function save(): Promise<void> {
  const started = write().finally(() => (writing = null))
  writing = started
  return started
}

async function settle(): Promise<void> {
  if (timer) await save()
  else await writing
}

async function savedAfterSettling(): Promise<boolean> {
  await settle()
  return saveState.value === 'saved'
}

async function write(): Promise<void> {
  if (timer) clearTimeout(timer)
  timer = null
  saveState.value = 'saving'
  const title = titleDraft.value.trim() === '' ? props.section.title : titleDraft.value
  const saved = await run(() => store.update(props.section.id, { title, bodyMarkdown: bodyDraft.value }))
  if (saved === null) {
    // Refused (a title another section has): show what is stored rather than what was refused.
    titleDraft.value = props.section.title
    saveState.value = 'unsaved'
    return
  }
  if (timer === null) saveState.value = 'saved'
}

// A section is its own pane instance, so it is read once; later changes from a session land only while nothing is being typed.
watch(
  () => props.section,
  (section) => {
    if (timer === null) adopt(section)
  },
  { immediate: true }
)

watch(
  () => props.section.id,
  () => {
    openFor(props.section.bodyMarkdown)
  },
  { immediate: true }
)

onUnmounted(() => {
  if (timer) void save()
})
</script>

<template>
  <ProjectPaneFrame :label="section.title" testid="section-pane" flush>
    <template #header>
      <div class="flex flex-wrap items-start gap-x-3 gap-y-2 px-5 pb-3 pt-3.5">
        <div class="min-w-56 flex-1">
          <template v-if="mode === 'write'">
            <label class="sr-only" :for="`section-title-${section.id}`">Page title</label>
            <input
              :id="`section-title-${section.id}`"
              v-model="titleDraft"
              maxlength="200"
              autocomplete="off"
              class="focus-ring -mx-1 w-full truncate rounded-key border-0 bg-transparent px-1 text-heading font-medium text-text hover:bg-surface-raised focus:bg-surface-raised"
              data-testid="section-title"
              @input="schedule"
              @keydown.enter.prevent="($event.target as HTMLInputElement).blur()"
            />
          </template>
          <h2 v-else class="truncate text-heading font-medium text-text" data-testid="section-heading">{{ titleDraft }}</h2>
          <p class="mt-1 flex flex-wrap items-center gap-x-2.5 text-small text-text-subtle">
            <span data-testid="section-area">{{ area }}</span>
            <span>Edited {{ relativeTime(section.updatedAt) }}</span>
            <span v-if="mode === 'write' || saveState !== 'saved'" :class="saveState === 'unsaved' ? 'text-warn' : ''" role="status" data-testid="section-save-state">{{ saveLabel }}</span>
          </p>
        </div>
        <div class="ml-auto flex shrink-0 items-center gap-2">
          <slot name="tools" :saved-after-settling="savedAfterSettling" />
          <AppModeToggle v-model="mode" testid-prefix="section-mode" />
          <HistoryKey :to="historyPath" :count="versionCount" />
          <TaskWidthMenu v-model="preferences.taskWidth" />
          <KnowledgeMoreKey :entries="menuEntries" :label="`Page ${section.title}`" testid="section-menu" @pick="choose" />
        </div>
      </div>
      <KnowledgeConfirmBar
        v-if="confirmingDelete"
        keep-label="Keep page"
        :confirm-label="entryCount ? `Delete page and ${entryCount} ${entryCount === 1 ? 'entry' : 'entries'}` : 'Delete page'"
        @keep="confirmingDelete = false"
        @confirm="confirmDelete"
      >
        Delete <b>{{ section.title }}</b>?
        <template v-if="entryCount">Its {{ entryCount }} Where to find it {{ entryCount === 1 ? 'entry goes' : 'entries go' }} with it.</template>
        <template v-else>Its text and its history go with it.</template>
      </KnowledgeConfirmBar>
      <slot name="notice" />
    </template>
    <template #default="{ editorHeight }">
      <div class="@container flex min-h-full flex-col">
        <div class="grid grow grid-cols-1 content-start @[920px]:grid-cols-[minmax(0,1fr)_372px] @[920px]:content-stretch">
          <div class="min-w-0">
            <Transition name="fade-quick" mode="out-in">
              <ProjectReadingColumn v-if="mode === 'write'" key="write" class="p-4">
                <AppMarkdownEditor
                  v-model="bodyDraft"
                  :height="writingHeight(editorHeight)"
                  grow
                  :path-root="project.repoFolder"
                  :picture-owner="{ kind: 'PAGE', id: section.id }"
                  :pages="pages"
                  :connections="connections"
                  placeholder="What a developer needs again. Link another page with [[page:Title]]."
                  @update:model-value="schedule"
                />
              </ProjectReadingColumn>
              <article v-else key="read" ref="article" class="knowledge-prose min-w-0" data-testid="section-page">
                <AppMarkdownEditor
                  :model-value="bodyDraft"
                  readonly
                  :read-settings="false"
                  :path-root="project.repoFolder"
                  :picture-owner="{ kind: 'PAGE', id: section.id }"
                  :pages="pages"
                  :connections="connections"
                  @open-page="emit('openPage', $event)"
                />
              </article>
            </Transition>
          </div>
          <aside
            class="order-first flex min-w-0 flex-col gap-5 border-b border-border px-4 pb-4 pt-3.5 @[920px]:order-none @[920px]:border-b-0 @[920px]:border-l"
            aria-label="Beside this page"
          >
            <slot name="margin" />
            <ProjectComponentOutline
              v-if="mode === 'read' && headings.length > 1"
              class="hidden @[920px]:flex"
              :headings="headings"
              @jump="jumpToHeading(article, $event)"
            />
          </aside>
        </div>
      </div>
      <ExportDialog v-if="exporting" :project="project" :initial="exporting" @close="exporting = null" />
    </template>
  </ProjectPaneFrame>
</template>
