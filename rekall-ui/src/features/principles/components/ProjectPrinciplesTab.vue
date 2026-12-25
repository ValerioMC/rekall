<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import AppliesTotals from './AppliesTotals.vue'
import BuiltWithRail, { type SourceState } from './BuiltWithRail.vue'
import ChoosingPanel from './ChoosingPanel.vue'
import OwnPrincipleView from './OwnPrincipleView.vue'
import PrincipleMapGrid from './PrincipleMapGrid.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppConfirm from '@/components/ui/AppConfirm.vue'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { useDiscardGuard } from '@/composables/useDiscardGuard'
import { usePrincipleStream } from '@/features/principles/composables/usePrincipleStream'
import * as choosing from '@/features/principles/lib/project-choice'
import { OWN_LAYER, ownPrinciplesOf, projectLayers } from '@/features/principles/lib/project-layers'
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
  project: Pick<Project, 'id' | 'title'>
}>()

const router = useRouter()
const libraryStore = usePrincipleLibraryStore()
const projectStore = useProjectPrinciplesStore()
const { languages, topics, loaded } = storeToRefs(libraryStore)
const { run } = useAsyncAction()

const pane = ref<Pane>(APPLIES)
const dirty = ref(false)
const pending = ref<PrincipleChoiceInput | null>(null)

const { asking, guard, askToLeave, confirm, cancel } = useDiscardGuard(dirty)

const current = computed(() => projectStore.principlesOf(props.project.id))
const choice = computed(() => pending.value ?? choosing.choiceOf(current.value))
const own = computed(() => ownPrinciplesOf(current.value.groups))
const count = computed(() => projectStore.countOf(props.project.id))
const ready = computed(() => loaded.value && projectStore.isLoaded(props.project.id))
const layers = computed(() => projectLayers(languages.value, current.value.groups, props.project.title))
const rows = computed(() => principleMap(layers.value, topics.value))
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

/** A saved principle is read where it was written; a new one returns to the map that now holds it. */
function written(): void {
  if (pane.value.kind === 'own') pane.value = pane.value.id ? { ...pane.value, editing: false } : APPLIES
}

async function loadAll(): Promise<void> {
  await run(() => Promise.all([libraryStore.load(), projectStore.load(props.project.id)]))
}

watch(
  () => props.project.id,
  () => {
    pane.value = APPLIES
    dirty.value = false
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
    <div v-else class="project">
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

        <template v-else-if="chosenSet">
          <AppliesTotals :count="count" :characters="current.totalCharacters" :layers="layers" />
          <ChoosingPanel
            class="mt-4.5"
            :set="chosenSet"
            :topics="topics"
            :choice="choice"
            :busy="pending !== null"
            @tick="tick"
            @whole="takeChosenWhole"
            @done="show(APPLIES)"
          />
        </template>

        <div v-else-if="count === 0" class="nothing" data-testid="project-principles-empty">
          <span class="ghost" aria-hidden="true">language</span>
          <h3 class="text-heading font-semibold text-text">Nothing applies to {{ project.title }} yet</h3>
          <p class="max-w-[560px] text-text-muted">
            {{
              languages.length > 0
                ? `Say what ${project.title} is built with on the left, taking a language or framework whole or ticking single principles. Or write a rule that only ${project.title} follows.`
                : `Write a language in the library first, or a rule that only ${project.title} follows.`
            }}
          </p>
          <p class="text-caption text-text-subtle" data-testid="project-principles-summary">Sessions of {{ project.title }} receive no principles.</p>
          <AppButton variant="primary" data-testid="own-new" @click="write(null)">+ Write one of {{ project.title }}’s own</AppButton>
        </div>

        <template v-else>
          <AppliesTotals :count="count" :characters="current.totalCharacters" :layers="layers" />
          <h3 class="mt-4.5 text-title font-semibold text-text">What applies to {{ project.title }}</h3>
          <p class="direction">
            <span>General</span>
            <span class="line" aria-hidden="true" />
            <span>Specific. On one topic, {{ project.title }}’s own wins, then the framework, then the language.</span>
          </p>
          <PrincipleMapGrid
            :layers="layers"
            :rows="rows"
            ranked
            @open="openPrinciple"
            @add="(_layerId, topicId) => write(topicId)"
          />
          <div class="mt-3.5 flex justify-end">
            <AppButton variant="primary" data-testid="own-new" @click="write(null)">+ Write one of {{ project.title }}’s own</AppButton>
          </div>
        </template>
      </div>
    </div>

    <Teleport to="body">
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
  padding: 56px 24px;
  border: 1px dashed var(--color-border-strong);
  border-radius: var(--radius-card);
  background: var(--color-surface);
  text-align: center;
}

.ghost {
  width: 200px;
  margin-bottom: 48px;
  padding: 2px 0;
  border: 1px dashed var(--color-border-strong);
  border-radius: var(--radius-key);
  color: var(--color-text-subtle);
  font-size: var(--text-micro);
}
</style>
