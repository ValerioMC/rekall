<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { AsyncMarkdownEditor as AppMarkdownEditor } from '@/components/ui/AsyncMarkdownEditor'
import AppModeToggle from '@/components/ui/AppModeToggle.vue'
import ExportDialog from '@/features/export/components/ExportDialog.vue'
import HistoryKey from '@/features/knowledge/components/HistoryKey.vue'
import KnowledgeConfirmBar from '@/features/knowledge/components/KnowledgeConfirmBar.vue'
import KnowledgeMoreKey from '@/features/knowledge/components/KnowledgeMoreKey.vue'
import FolderPickerButton from '@/features/project/components/FolderPickerButton.vue'
import ProjectComponentOutline from '@/features/project/components/ProjectComponentOutline.vue'
import ProjectPaneFrame from '@/features/project/components/ProjectPaneFrame.vue'
import ProjectReadingColumn from '@/features/project/components/ProjectReadingColumn.vue'
import TaskWidthMenu from '@/features/task/components/TaskWidthMenu.vue'
import { usePreferencesStore } from '@/features/settings/store/preferences.store'
import { relativeTime } from '@/common/format/relative-time'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { useEditorMode } from '@/composables/useEditorMode'
import { knowledgePath } from '@/features/knowledge/lib/knowledge-address'
import { relativeToRoot } from '@/features/project/lib/component-folder'
import { jumpToHeading } from '@/features/project/lib/heading-jump'
import { outlineOf } from '@/features/project/lib/markdown-outline'
import { useProjectComponentsStore } from '@/features/project/store/projectComponents.store'
import { columnMaxWidth } from '@/features/task/model/task-width'
import type { PopoverMenuEntry } from '@/components/ui/PopoverMenu.vue'
import type { Project } from '@/features/catalog/model/catalog'
import type { ExportSelection } from '@/features/export/model/project-export'
import type { Direction } from '@/features/project/lib/section-order'
import type { ProjectComponent } from '@/features/project/model/project-component'

/**
 * One component of the knowledge base: what it is for, then the structured description a developer
 * reads to understand it and change it. Every field saves on its own after a pause in typing.
 */
const props = defineProps<{
  project: Project
  component: ProjectComponent
  canMoveUp: boolean
  canMoveDown: boolean
  versionCount: number
}>()

const emit = defineEmits<{ move: [direction: Direction]; delete: [] }>()

const SAVE_DELAY_MS = 700
const SUMMARY_MAX_CHARACTERS = 500

const store = useProjectComponentsStore()
const preferences = usePreferencesStore()
const { run } = useAsyncAction()

const nameDraft = ref('')
const folderDraft = ref('')
const summaryDraft = ref('')
const descriptionDraft = ref('')
const { mode, openFor } = useEditorMode('read')
const saveState = ref<'saved' | 'unsaved' | 'saving'>('saved')
const article = ref<HTMLElement | null>(null)
const confirmingDelete = ref(false)
const exporting = ref<ExportSelection | null>(null)
let timer: ReturnType<typeof setTimeout> | null = null

const saveLabel = computed(() => ({ saved: 'Saved', unsaved: 'Unsaved', saving: 'Saving' })[saveState.value])
const headings = computed(() => outlineOf(descriptionDraft.value))
const hasDescription = computed(() => descriptionDraft.value.trim() !== '')
const repoFolder = computed(() => props.project.repoFolder)
const shownFolder = computed(
  () => (repoFolder.value ? relativeToRoot(props.component.folder, repoFolder.value) : null) ?? props.component.folder
)
const historyPath = computed(() =>
  knowledgePath(props.component.projectId, { view: 'component', componentId: props.component.id, history: true })
)
const menuEntries = computed<readonly PopoverMenuEntry[]>(() => [
  { kind: 'item', id: 'up', label: 'Move up', disabled: !props.canMoveUp },
  { kind: 'item', id: 'down', label: 'Move down', disabled: !props.canMoveDown },
  { kind: 'separator' },
  { kind: 'item', id: 'export', label: 'Export' },
  { kind: 'item', id: 'delete', label: 'Delete component', tone: 'danger' }
])

function choose(id: string): void {
  if (id === 'up' || id === 'down') emit('move', id)
  else if (id === 'export') void showExport()
  else confirmingDelete.value = true
}

async function showExport(): Promise<void> {
  await settle()
  exporting.value = { blueprint: false, sectionIds: [], componentIds: [props.component.id] }
}

function confirmDelete(): void {
  confirmingDelete.value = false
  emit('delete')
}

function adopt(component: ProjectComponent): void {
  nameDraft.value = component.name
  folderDraft.value = component.folder
  summaryDraft.value = component.summary
  descriptionDraft.value = component.description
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

async function write(): Promise<void> {
  if (timer) clearTimeout(timer)
  timer = null
  saveState.value = 'saving'
  const name = nameDraft.value.trim() === '' ? props.component.name : nameDraft.value.trim()
  const folder = folderDraft.value.trim() === '' ? props.component.folder : folderDraft.value.trim()
  const saved = await run(() =>
    store.update(props.component.id, { name, folder, summary: summaryDraft.value, description: descriptionDraft.value })
  )
  if (saved === null) {
    adopt(props.component)
    saveState.value = 'unsaved'
    return
  }
  if (timer === null) saveState.value = 'saved'
}

function folderChosen(chosen: string): void {
  folderDraft.value = chosen
  schedule()
}

// A component is its own pane instance, so it is read once; later changes from a session land only while nothing is being typed.
watch(
  () => props.component,
  (component) => {
    if (timer === null) adopt(component)
  },
  { immediate: true }
)

watch(
  () => props.component.id,
  () => {
    openFor(props.component.description)
  },
  { immediate: true }
)

onUnmounted(() => {
  if (timer) void save()
})
</script>

<template>
  <ProjectPaneFrame :label="component.name" testid="component-pane" flush>
    <template #header>
      <div class="flex items-start gap-3 px-5 pb-3 pt-3.5">
        <div class="min-w-0 flex-1">
          <template v-if="mode === 'write'">
            <label class="sr-only" :for="`component-name-${component.id}`">Component name</label>
            <input
              :id="`component-name-${component.id}`"
              v-model="nameDraft"
              maxlength="200"
              autocomplete="off"
              spellcheck="false"
              class="focus-ring -mx-1 w-full truncate rounded-key border-0 bg-transparent px-1 text-heading font-medium text-text hover:bg-surface-raised focus:bg-surface-raised"
              data-testid="component-name"
              @input="schedule"
              @keydown.enter.prevent="($event.target as HTMLInputElement).blur()"
            />
          </template>
          <h2 v-else class="truncate text-heading font-medium text-text" data-testid="component-heading">{{ nameDraft }}</h2>
          <p class="mt-1 flex flex-wrap items-center gap-x-2.5 text-small text-text-subtle">
            <span>Component</span>
            <span class="min-w-0 truncate font-mono text-caption" :title="component.folder" data-testid="component-folder-line">{{ shownFolder }}</span>
            <span>Edited {{ relativeTime(component.updatedAt) }}</span>
            <span v-if="mode === 'write' || saveState !== 'saved'" :class="saveState === 'unsaved' ? 'text-warn' : ''" role="status" data-testid="component-save-state">{{ saveLabel }}</span>
          </p>
        </div>
        <div class="flex shrink-0 items-center gap-2">
          <AppModeToggle v-model="mode" testid-prefix="component-mode" />
          <HistoryKey :to="historyPath" :count="versionCount" />
          <TaskWidthMenu v-model="preferences.taskWidth" />
          <KnowledgeMoreKey :entries="menuEntries" :label="`Component ${component.name}`" testid="component-menu" @pick="choose" />
        </div>
      </div>
      <KnowledgeConfirmBar
        v-if="confirmingDelete"
        keep-label="Keep component"
        confirm-label="Delete component"
        @keep="confirmingDelete = false"
        @confirm="confirmDelete"
      >
        Delete <b>{{ component.name }}</b>? Its description and its history go with it. The folder on disk is not touched.
      </KnowledgeConfirmBar>
    </template>

    <template #default="{ editorHeight }">
      <Transition name="fade-quick" mode="out-in">
        <ProjectReadingColumn v-if="mode === 'write'" key="write" class="flex flex-col gap-3 p-4">
          <div>
            <label class="mb-1 block text-caption text-text-muted" :for="`component-folder-${component.id}`">Folder</label>
            <div class="flex items-center gap-1.5">
              <input
                :id="`component-folder-${component.id}`"
                v-model="folderDraft"
                class="field text-text h-8 min-w-0 flex-1 rounded-control px-2 font-mono text-caption"
                maxlength="1000"
                autocomplete="off"
                spellcheck="false"
                placeholder="/path/to/the/component"
                data-testid="component-folder"
                @input="schedule"
              />
              <FolderPickerButton :root="repoFolder" :current="folderDraft" data-testid="component-browse" @pick="folderChosen" />
            </div>
          </div>
          <div>
            <div class="mb-1 flex items-baseline justify-between gap-3">
              <label class="text-caption text-text-muted" :for="`component-summary-${component.id}`">Summary</label>
              <span
                class="font-mono text-micro tabular-nums"
                :class="summaryDraft.length > SUMMARY_MAX_CHARACTERS ? 'text-danger' : 'text-text-subtle'"
              >
                {{ summaryDraft.length }}/{{ SUMMARY_MAX_CHARACTERS }}
              </span>
            </div>
            <textarea
              :id="`component-summary-${component.id}`"
              v-model="summaryDraft"
              rows="3"
              class="field text-text block w-full resize-y rounded-control p-2 text-small leading-relaxed"
              placeholder="What it is for and what it owns, in two or three sentences. Every context that loads the project carries this."
              data-testid="component-summary"
              @input="schedule"
            />
          </div>
          <div>
            <p class="mb-1 text-caption text-text-muted">Description</p>
            <AppMarkdownEditor
              v-model="descriptionDraft"
              :height="editorHeight"
              grow
              :path-root="repoFolder"
              :picture-owner="{ kind: 'COMPONENT', id: component.id }"
              placeholder="Purpose, interfaces, configuration, how to run it and where a change goes. Tables and mermaid diagrams are drawn."
              @update:model-value="schedule"
            />
          </div>
        </ProjectReadingColumn>

        <div v-else key="read" class="@container">
          <div class="grid gap-x-6 @[920px]:grid-cols-[minmax(0,1fr)_200px]">
            <article ref="article" class="knowledge-prose min-w-0" data-testid="component-page">
              <p
                v-if="summaryDraft"
                class="knowledge-summary px-8 pt-6 text-title leading-relaxed text-text"
                :style="{ maxWidth: columnMaxWidth(preferences.taskWidth) }"
                data-testid="component-summary-read"
              >
                {{ summaryDraft }}
              </p>
              <AppMarkdownEditor v-if="hasDescription" :model-value="descriptionDraft" readonly :read-settings="false" :path-root="repoFolder" />
              <p v-else class="max-w-[60ch] px-8 pt-5 text-small leading-relaxed text-text-subtle" data-testid="component-no-description">
                Nothing is written about this component beyond its summary. <span class="text-text-muted">Scan folder</span> has a
                session read it and write the page, or switch to Write and describe it yourself.
              </p>
            </article>
            <ProjectComponentOutline
              v-if="headings.length > 1"
              class="hidden self-start px-4 pt-6 @[920px]:flex"
              :headings="headings"
              @jump="jumpToHeading(article, $event)"
            />
          </div>
        </div>
      </Transition>
      <ExportDialog v-if="exporting" :project="project" :initial="exporting" @close="exporting = null" />
    </template>
  </ProjectPaneFrame>
</template>
