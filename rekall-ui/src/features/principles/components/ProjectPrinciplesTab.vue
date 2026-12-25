<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import AppliesTotals from './AppliesTotals.vue'
import BuiltWithRail, { type SourceState } from './BuiltWithRail.vue'
import ChoosingPanel from './ChoosingPanel.vue'
import ExportSlip from './ExportSlip.vue'
import ImportPrinciplesDialog from './ImportPrinciplesDialog.vue'
import OwnPrincipleView from './OwnPrincipleView.vue'
import PrincipleMapGrid from './PrincipleMapGrid.vue'
import TransferGlyph from './TransferGlyph.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppConfirm from '@/components/ui/AppConfirm.vue'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { useDiscardGuard } from '@/composables/useDiscardGuard'
import { principlesFileUrl } from '@/features/principles/api/principles.api'
import { usePrincipleStream } from '@/features/principles/composables/usePrincipleStream'
import { exportLines } from '@/features/principles/lib/principle-export'
import * as choosing from '@/features/principles/lib/project-choice'
import { OWN_LAYER, ownPrinciplesOf, projectLayers } from '@/features/principles/lib/project-layers'
import { libraryTotals } from '@/features/principles/lib/principle-library'
import { principleMap } from '@/features/principles/lib/principle-map'
import type { PrincipleChoiceInput, PrincipleSet } from '@/features/principles/model/principles'
import { usePrincipleLibraryStore } from '@/features/principles/store/principleLibrary.store'
import { useProjectPrinciplesStore } from '@/features/principles/store/projectPrinciples.store'
import type { Project } from '@/features/catalog/model/catalog'
import type { PrincipleId, PrincipleSetId, PrincipleTopicId } from '@/model/branded'

type Pane =
  | { readonly kind: 'applies' }
  | { readonly kind: 'choosing'; readonly setId: PrincipleSetId }
  | { readonly kind: 'own'; readonly id: PrincipleId | null; readonly editing: boolean; readonly topicId: PrincipleTopicId | null }

const APPLIES: Pane = { kind: 'applies' }

const props = defineProps<{
  project: Pick<Project, 'id' | 'title' | 'label'>
}>()

const router = useRouter()
const libraryStore = usePrincipleLibraryStore()
const projectStore = useProjectPrinciplesStore()
const { languages, topics, loaded } = storeToRefs(libraryStore)
const { run } = useAsyncAction()

const pane = ref<Pane>(APPLIES)
const dirty = ref(false)
const pending = ref<PrincipleChoiceInput | null>(null)
const exporting = ref(false)
const importing = ref(false)
const transferKeys = useTemplateRef<HTMLElement>('transferKeys')

const { asking, guard, askToLeave, confirm, cancel } = useDiscardGuard(dirty)

const current = computed(() => projectStore.principlesOf(props.project.id))
const choice = computed(() => pending.value ?? choosing.choiceOf(current.value))
const own = computed(() => ownPrinciplesOf(current.value.groups))
const count = computed(() => projectStore.countOf(props.project.id))
const ready = computed(() => loaded.value && projectStore.isLoaded(props.project.id))
const exported = computed(() => exportLines(languages.value, choice.value, own.value.length, props.project.title))
const writeVariant = computed(() => (exporting.value ? 'secondary' : 'primary'))
const layers = computed(() => projectLayers(languages.value, current.value.groups, props.project.title))
const rows = computed(() => principleMap(layers.value, topics.value))
const libraryHolds = computed(() => libraryTotals(languages.value).principles > 0)
const chosenSet = computed(() => (pane.value.kind === 'choosing' ? libraryStore.setById(pane.value.setId) : null))
const ownShown = computed(() => {
  const open = pane.value
  return open.kind === 'own' ? (own.value.find((principle) => principle.id === open.id) ?? null) : null
})

function stateOf(set: PrincipleSet): SourceState {
  const open = pane.value.kind === 'choosing' && pane.value.setId === set.id
  const use = choosing.useOfSource(choice.value, set)
  const ticked = choosing.tickedCount(choice.value, set)
  return { use: use === 'none' && open ? 'chosen' : use, ticked, leftOut: use === 'whole' ? set.principles.length - ticked : 0 }
}

function show(next: Pane): void {
  guard(() => {
    dirty.value = false
    pane.value = next
  })
}

async function send(next: PrincipleChoiceInput): Promise<void> {
  if (pending.value) return
  pending.value = next
  try {
    await run(() => projectStore.replaceAdoption(props.project.id, next))
  } finally {
    pending.value = null
  }
}

function useSource(setId: PrincipleSetId, use: choosing.SourceUse): void {
  const set = libraryStore.setById(setId)
  if (!set) return
  const before = choosing.useOfSource(choice.value, set)
  if (use === 'chosen') {
    if (before === 'whole') void send(choosing.keepToday(choice.value, set))
    show({ kind: 'choosing', setId })
    return
  }
  if (pane.value.kind === 'choosing' && pane.value.setId === setId) show(APPLIES)
  const next = use === 'whole' ? choosing.takeWhole(choice.value, set) : choosing.stopUsing(choice.value, set)
  if (before !== use) void send(next)
}

function tick(ids: readonly PrincipleId[], ticked: boolean): void {
  if (chosenSet.value) void send(choosing.tick(choice.value, chosenSet.value, ids, ticked))
}

function takeChosenWhole(): void {
  if (chosenSet.value) void send(choosing.takeWhole(choice.value, chosenSet.value))
}

function write(topicId: PrincipleTopicId | null): void {
  show({ kind: 'own', id: null, editing: true, topicId })
}

function openPrinciple(layerId: string, id: PrincipleId): void {
  if (layerId === OWN_LAYER) show({ kind: 'own', id, editing: false, topicId: null })
  else void router.push({ name: 'principles', params: { setId: layerId }, query: { principle: id } })
}

function editOwn(): void {
  if (pane.value.kind === 'own') pane.value = { ...pane.value, editing: true }
}

function written(): void {
  if (pane.value.kind === 'own') pane.value = pane.value.id ? { ...pane.value, editing: false } : APPLIES
}

function openImport(): void {
  guard(() => {
    dirty.value = false
    if (pane.value.kind === 'own' && pane.value.editing) pane.value = APPLIES
    exporting.value = false
    importing.value = true
  })
}

function focusIsLost(): boolean {
  const focused = document.activeElement
  return focused === null || focused === document.body || focused.closest('[inert]') !== null
}

async function closeImport(): Promise<void> {
  importing.value = false
  await nextTick()
  if (focusIsLost()) transferKeys.value?.querySelector('button')?.focus()
}

async function loadAll(): Promise<void> {
  await run(() => Promise.all([libraryStore.load(), projectStore.load(props.project.id)]))
}

watch(
  () => props.project.id,
  () => {
    pane.value = APPLIES
    dirty.value = false
    exporting.value = false
    importing.value = false
    void loadAll()
  },
  { immediate: true }
)

usePrincipleStream((event) => {
  if (event.projectId === null) void libraryStore.load().catch(() => undefined)
  if (!dirty.value) void projectStore.applyEvent(event.projectId, props.project.id).catch(() => undefined)
})

onBeforeRouteLeave(() => askToLeave())
</script>

<template>
  <div class="principles-pane min-h-0 overflow-y-auto" data-testid="project-principles-tab">
    <p v-if="!ready" class="text-small text-text-subtle" role="status">Reading the principles…</p>
    <template v-else>
      <AppliesTotals class="mb-4" :project-title="project.title" :count="count" :characters="current.totalCharacters" :layers="layers">
        <span v-if="exported.length === 0" id="nothing-to-export" class="mr-1.5 text-caption text-text-subtle">Nothing to export yet.</span>
        <span ref="transferKeys" class="contents">
          <AppButton size="sm" variant="quiet" data-testid="principles-import" @click="openImport">
            <TransferGlyph direction="in" />
            Import
          </AppButton>
        </span>
        <AppButton
          v-if="exported.length === 0"
          size="sm"
          variant="quiet"
          disabled
          aria-describedby="nothing-to-export"
          data-testid="principles-export"
        >
          <TransferGlyph direction="out" />
          Export
        </AppButton>
        <ExportSlip
          v-else
          v-model:open="exporting"
          :project-title="project.title"
          :file-name="`${project.label}-principles.json`"
          :url="principlesFileUrl(project.id)"
          :lines="exported"
        />
      </AppliesTotals>

      <div class="project">
        <BuiltWithRail
          :project-title="project.title"
          :languages="languages"
          :state-of="stateOf"
          :own-count="own.length"
          :busy="pending !== null"
          @use="useSource"
          @open="show({ kind: 'choosing', setId: $event })"
        />

        <div class="min-w-0">
          <OwnPrincipleView
            v-if="pane.kind === 'own'"
            :project-id="project.id"
            :project-title="project.title"
            :principle="ownShown"
            :own="own"
            :editing="pane.editing"
            :topic-id="pane.topicId"
            :topics="topics"
            :languages="languages"
            @edit="editOwn"
            @close="show(APPLIES)"
            @written="written"
            @dirty="dirty = $event"
          />

          <ChoosingPanel
            v-else-if="chosenSet"
            :set="chosenSet"
            :topics="topics"
            :choice="choice"
            :busy="pending !== null"
            @tick="tick"
            @whole="takeChosenWhole"
            @done="show(APPLIES)"
          />

          <div v-else-if="count === 0" class="nothing" data-testid="project-principles-empty">
            <h3 class="text-heading font-semibold text-text">Nothing applies to {{ project.title }} yet</h3>
            <p class="max-w-[56ch] text-pretty text-text-muted">
              {{
                libraryHolds
                  ? `Take General and what ${project.title} is built with on the left, or write a rule that only ${project.title} follows.`
                  : `Write a principle in the library first, or a rule that only ${project.title} follows.`
              }}
              If a project in another Rekall already has its principles, bring them here as a file.
            </p>
            <div class="mt-1.5 flex flex-wrap justify-center gap-2">
              <AppButton data-testid="principles-import-first" @click="openImport">
                <TransferGlyph direction="in" />
                Import a file
              </AppButton>
              <AppButton :variant="writeVariant" data-testid="own-new" @click="write(null)">+ Write one of {{ project.title }}’s own</AppButton>
            </div>
          </div>

          <template v-else>
            <h3 class="text-title font-semibold text-text">What applies to {{ project.title }}</h3>
            <p class="direction">
              <span>General</span>
              <span class="line" aria-hidden="true" />
              <span>Specific. On one topic, {{ project.title }}’s own wins, then the framework, then the language, then General.</span>
            </p>
            <PrincipleMapGrid
              :layers="layers"
              :rows="rows"
              ranked
              @open="openPrinciple"
              @add="(_layerId, topicId) => write(topicId)"
            />
            <div class="mt-3.5 flex justify-end">
              <AppButton :variant="writeVariant" data-testid="own-new" @click="write(null)">+ Write one of {{ project.title }}’s own</AppButton>
            </div>
          </template>
        </div>
      </div>
    </template>

    <Teleport to="body">
      <Transition name="dialog">
        <ImportPrinciplesDialog v-if="importing" :project="project" @close="closeImport" />
      </Transition>
      <Transition name="dialog">
        <AppConfirm
          v-if="asking"
          title="Discard your edits?"
          body="This principle has changes that are not saved."
          blast="the unsaved text is lost"
          confirm-label="Discard"
          @cancel="cancel"
          @confirm="confirm"
        />
      </Transition>
    </Teleport>
  </div>
</template>

<style scoped>
.principles-pane {
  container: principles / inline-size;
}

.project {
  display: grid;
  grid-template-columns: 330px minmax(0, 1fr);
  align-items: start;
  gap: 20px;
}

@container principles (width < 70rem) {
  .project {
    grid-template-columns: 280px minmax(0, 1fr);
  }
}

@container principles (width < 46rem) {
  .project {
    grid-template-columns: minmax(0, 1fr);
  }
}

.direction {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 14px 0 8px;
  color: var(--color-text-subtle);
  font-size: var(--text-caption);
}

.line {
  position: relative;
  flex: 0 1 120px;
  height: 1px;
  background: var(--color-border-field);
}

.line::after {
  content: '';
  position: absolute;
  right: 0;
  top: -3px;
  width: 6px;
  height: 6px;
  border-top: 1px solid var(--color-border-field);
  border-right: 1px solid var(--color-border-field);
  transform: rotate(45deg);
}

.nothing {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: 64px 24px;
  border: 1px dashed var(--color-border-strong);
  border-radius: var(--radius-card);
  background: var(--color-surface);
  text-align: center;
}
</style>
