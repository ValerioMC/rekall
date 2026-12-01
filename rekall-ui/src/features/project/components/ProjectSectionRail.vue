<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import PopoverMenu, { type PopoverMenuEntry } from '@/components/ui/PopoverMenu.vue'
import ProjectSectionContextGroup, { type DropTarget } from '@/features/project/components/ProjectSectionContextGroup.vue'
import { canMoveContext, layoutOf } from '@/features/project/lib/section-layout'
import type { Direction } from '@/features/project/lib/section-order'
import type { ProjectSection } from '@/features/project/model/project-section'
import type { SectionContext } from '@/features/project/model/section-context'
import type { ProjectSectionId, SectionContextId } from '@/model/branded'

/** The pages of the knowledge base by area, with the menu that adds to it and the fields to name a page or an area. */
const props = defineProps<{
  contexts: readonly SectionContext[]
  sections: readonly ProjectSection[]
  selectedId: ProjectSectionId | null
  changedIds: ReadonlySet<ProjectSectionId>
  trialIds?: ReadonlySet<ProjectSectionId>
  loading: boolean
  creating: boolean
  /** Why no session can be opened on the project, or `null` when one can. */
  sessionRefusal: string | null
  /** Whether what a session writes waits for a person. */
  reviewsWrites: boolean
}>()

const emit = defineEmits<{
  create: [title: string, contextId: SectionContextId | null]
  createContext: [title: string]
  renameContext: [id: SectionContextId, title: string]
  moveContext: [id: SectionContextId, direction: Direction]
  deleteContext: [id: SectionContextId]
  movePage: [id: ProjectSectionId, contextId: SectionContextId, beforeId: ProjectSectionId | null]
  autoconfigure: []
  scanFolder: []
  import: []
}>()

const menuOpen = ref(false)
const collapsed = ref<ReadonlySet<SectionContextId>>(new Set())
const composingIn = ref<SectionContextId | null>(null)
const composingFirstPage = ref(false)
const composingContext = ref(false)
const contextTitle = ref('')
const firstPageTitle = ref('')
const contextInput = ref<HTMLInputElement | null>(null)
const firstPageInput = ref<HTMLInputElement | null>(null)
const draggedId = ref<ProjectSectionId | null>(null)
const dropTarget = ref<DropTarget | null>(null)

const layout = computed(() => layoutOf(props.contexts, props.sections))
const selectedContextId = computed(() => props.sections.find((section) => section.id === props.selectedId)?.contextId ?? null)
const nothingYet = computed(() => props.contexts.length === 0 && props.sections.length === 0)
const menuEntries = computed<readonly PopoverMenuEntry[]>(() => [
  { kind: 'item', id: 'page', label: 'New page' },
  { kind: 'item', id: 'area', label: 'New area' },
  { kind: 'item', id: 'import', label: 'Import a markdown file' },
  { kind: 'separator' },
  sessionEntry(
    'autoconfigure',
    'Autoconfigure',
    props.reviewsWrites
      ? 'A session writes how to contribute, for you to review'
      : 'A session writes how to contribute, from the repository'
  ),
  sessionEntry(
    'folder',
    'Scan folder',
    props.reviewsWrites ? 'The components a session finds wait for your review' : 'A session records the components it finds'
  )
])

function sessionEntry(id: string, label: string, purpose: string): PopoverMenuEntry {
  return { kind: 'item', id, label, hint: props.sessionRefusal ?? purpose, disabled: props.sessionRefusal !== null }
}

function choose(id: string): void {
  if (id === 'page') void startNewPage()
  else if (id === 'area') void startNewContext()
  else if (id === 'import') emit('import')
  else if (id === 'autoconfigure') emit('autoconfigure')
  else emit('scanFolder')
}

function sectionsIn(context: SectionContext): ProjectSection[] {
  return props.sections.filter((section) => section.contextId === context.id)
}

function isOpen(context: SectionContext): boolean {
  return !collapsed.value.has(context.id)
}

function toggle(context: SectionContext): void {
  const next = new Set(collapsed.value)
  if (!next.delete(context.id)) next.add(context.id)
  collapsed.value = next
}

function reveal(contextId: SectionContextId): void {
  const next = new Set(collapsed.value)
  next.delete(contextId)
  collapsed.value = next
}

async function startNewPage(): Promise<void> {
  const target = selectedContextId.value ?? props.contexts[0]?.id ?? null
  if (target === null) {
    composingFirstPage.value = true
    await nextTick()
    firstPageInput.value?.focus()
    return
  }
  reveal(target)
  composingIn.value = target
}

function submitPage(contextId: SectionContextId, title: string): void {
  if (props.creating) return
  composingIn.value = null
  emit('create', title, contextId)
}

function submitFirstPage(): void {
  const wanted = firstPageTitle.value.trim()
  if (!wanted || props.creating) return
  emit('create', wanted, null)
  stopFirstPage()
}

function stopFirstPage(): void {
  composingFirstPage.value = false
  firstPageTitle.value = ''
}

async function startNewContext(): Promise<void> {
  composingContext.value = true
  await nextTick()
  contextInput.value?.focus()
}

function submitContext(): void {
  const wanted = contextTitle.value.trim()
  if (!wanted) return
  emit('createContext', wanted)
  stopNewContext()
}

function stopNewContext(): void {
  composingContext.value = false
  contextTitle.value = ''
}

function beginDrag(id: ProjectSectionId, event: DragEvent): void {
  draggedId.value = id
  if (!event.dataTransfer) return
  event.dataTransfer.effectAllowed = 'move'
  event.dataTransfer.setData('text/plain', id)
}

function endDrag(): void {
  draggedId.value = null
  dropTarget.value = null
}

function drop(): void {
  const moved = draggedId.value
  const target = dropTarget.value
  endDrag()
  if (moved !== null && target !== null) emit('movePage', moved, target.contextId, target.beforeId)
}

defineExpose({ startNewPage })
</script>

<template>
  <section class="flex flex-col gap-1" aria-label="Pages" data-testid="project-section-rail">
    <div class="sticky top-0 z-10 flex items-center justify-between gap-2 bg-canvas pb-1 pl-2.5">
      <h2 class="text-small font-semibold text-text-muted">Pages</h2>
      <PopoverMenu v-model:open="menuOpen" :entries="menuEntries" label="Add to the knowledge base" align="right" @pick="choose">
        <template #trigger="{ toggle: toggleMenu }">
          <AppButton
            size="sm"
            aria-haspopup="menu"
            :aria-expanded="menuOpen"
            data-popover-trigger
            data-testid="rail-new"
            @click="toggleMenu"
          >
            <svg class="size-3" viewBox="0 0 14 14" fill="none" aria-hidden="true">
              <path d="M7 2.5v9M2.5 7h9" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
            </svg>
            New
            <svg class="size-2.5" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="m4 6 4 4 4-4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </AppButton>
        </template>
      </PopoverMenu>
    </div>

    <Transition name="detail">
      <form v-if="composingContext" data-testid="rail-new-context-form" @submit.prevent="submitContext">
        <label class="sr-only" for="new-context-title">Area name</label>
        <input
          id="new-context-title"
          ref="contextInput"
          v-model="contextTitle"
          maxlength="200"
          autocomplete="off"
          placeholder="Area, then Enter"
          class="field text-text h-(--spacing-control) w-full rounded-control px-2.5 text-body"
          data-testid="rail-new-context-title"
          @keydown.esc.stop.prevent="stopNewContext"
          @blur="contextTitle.trim() === '' && stopNewContext()"
        />
        <p class="px-2.5 pt-1.5 text-caption text-text-subtle">Enter adds an empty area. Esc cancels.</p>
      </form>
    </Transition>

    <Transition name="detail">
      <form v-if="composingFirstPage" data-testid="rail-new-form" @submit.prevent="submitFirstPage">
        <label class="sr-only" for="new-section-title">Page title</label>
        <input
          id="new-section-title"
          ref="firstPageInput"
          v-model="firstPageTitle"
          maxlength="200"
          autocomplete="off"
          placeholder="Title, then Enter"
          class="field text-text h-(--spacing-control) w-full rounded-control px-2.5 text-body"
          data-testid="rail-new-title"
          @keydown.esc.stop.prevent="stopFirstPage"
          @blur="firstPageTitle.trim() === '' && stopFirstPage()"
        />
      </form>
    </Transition>

    <div v-if="loading && nothingYet" class="flex flex-col gap-1.5 pt-1" role="status" aria-live="polite" aria-busy="true">
      <span class="sr-only">Loading pages</span>
      <div v-for="row in 2" :key="row" class="skeleton h-8 rounded-control" />
    </div>

    <div v-else class="flex flex-col gap-1">
      <ProjectSectionContextGroup
        v-for="context in contexts"
        :key="context.id"
        :context="context"
        :sections="sectionsIn(context)"
        :selected-id="selectedId"
        :changed-ids="changedIds"
        :trial-ids="trialIds"
        :open="isOpen(context)"
        :composing="composingIn === context.id"
        :can-move-up="canMoveContext(layout, context.id, 'up')"
        :can-move-down="canMoveContext(layout, context.id, 'down')"
        :dragged-id="draggedId"
        :drop-target="dropTarget"
        @toggle="toggle(context)"
        @compose="reveal(context.id); composingIn = context.id"
        @composed="submitPage(context.id, $event)"
        @compose-cancel="composingIn = null"
        @rename="emit('renameContext', context.id, $event)"
        @move-up="emit('moveContext', context.id, 'up')"
        @move-down="emit('moveContext', context.id, 'down')"
        @delete="emit('deleteContext', context.id)"
        @drag-start="beginDrag"
        @drag-end="endDrag"
        @drag-over="dropTarget = $event"
        @drop="drop"
      />
    </div>

    <p
      v-if="!loading && nothingYet && !composingFirstPage && !composingContext"
      class="px-2.5 py-1 text-small text-text-subtle"
      data-testid="rail-empty"
    >
      No pages yet.
    </p>
  </section>
</template>
