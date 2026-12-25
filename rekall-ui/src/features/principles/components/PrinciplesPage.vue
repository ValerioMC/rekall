<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, RouterLink, useRoute, useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import AppButton from '@/components/ui/AppButton.vue'
import AppConfirm from '@/components/ui/AppConfirm.vue'
import AppEmptyState from '@/components/ui/AppEmptyState.vue'
import FindField from '@/components/ui/FindField.vue'
import LibrarySubNav from '@/features/diagram/components/LibrarySubNav.vue'
import LanguageMapView from './LanguageMapView.vue'
import LibraryShelf from './LibraryShelf.vue'
import ManageLibrary from './ManageLibrary.vue'
import MoveConfirm from './MoveConfirm.vue'
import type { MoveTarget } from './MoveMenu.vue'
import PrincipleFindResults from './PrincipleFindResults.vue'
import PrincipleLibraryEmpty from './PrincipleLibraryEmpty.vue'
import PrincipleReadView from './PrincipleReadView.vue'
import PrincipleSetDialog from './PrincipleSetDialog.vue'
import PrincipleWriteView from './PrincipleWriteView.vue'
import { claimCustomHeader } from '@/composables/useHeaderAnchor'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { useDiscardGuard } from '@/composables/useDiscardGuard'
import { usePrincipleMove } from '@/features/principles/composables/usePrincipleMove'
import { usePrincipleStream } from '@/features/principles/composables/usePrincipleStream'
import { placeGroups } from '@/features/principles/lib/places'
import { principleDeleteBlast } from '@/features/principles/lib/principle-copy'
import { findPrinciples } from '@/features/principles/lib/principle-find'
import { generalOf, languageHolding, libraryTotals } from '@/features/principles/lib/principle-library'
import type { PrincipleSet } from '@/features/principles/model/principles'
import { usePrincipleLibraryStore } from '@/features/principles/store/principleLibrary.store'
import { asPrincipleId, asPrincipleSetId, type PrincipleId, type PrincipleSetId, type PrincipleTopicId } from '@/model/branded'
import { useConsoleStore } from '@/stores/console.store'

interface Writing {
  readonly edited: boolean
  readonly setId: PrincipleSetId | null
  readonly topicId: PrincipleTopicId | null
}

claimCustomHeader()

const route = useRoute()
const router = useRouter()
const store = usePrincipleLibraryStore()
const { topics, languages, loaded } = storeToRefs(store)
const consoleStore = useConsoleStore()
const { run, isRunning } = useAsyncAction()

const loadFailed = ref(false)
const needle = ref('')
const setDialog = ref<{ readonly parent: PrincipleSet | null; readonly existing?: PrincipleSet } | null>(null)
const deletingPrinciple = ref(false)
const writing = ref<Writing | null>(null)
const dirty = ref(false)

const { asking, guard, askToLeave, confirm, cancel } = useDiscardGuard(dirty)
const { pending, impact, moving, request, accept, cancel: cancelMove } = usePrincipleMove(followMoved)

const routeSetId = computed<PrincipleSetId | null>(() => {
  const raw = Array.isArray(route.params['setId']) ? route.params['setId'][0] : route.params['setId']
  return typeof raw === 'string' && raw.length > 0 ? asPrincipleSetId(raw) : null
})

const routePrincipleId = computed<PrincipleId | null>(() => {
  const raw = route.query['principle']
  return typeof raw === 'string' && raw.length > 0 ? asPrincipleId(raw) : null
})

const routeSet = computed(() => store.setById(routeSetId.value))
const language = computed(() => (routeSetId.value ? languageHolding(languages.value, routeSetId.value) : null))
const selectedPrinciple = computed(
  () => routeSet.value?.principles.find((principle) => principle.id === routePrincipleId.value) ?? null
)
const places = computed(() => placeGroups(languages.value))

const focusedId = computed<PrincipleSetId | null>(() => {
  if (!routeSet.value) return null
  if (routeSet.value.parentId) return routeSet.value.id
  return route.query['focus'] === 'language' ? routeSet.value.id : null
})

const totals = computed(() => libraryTotals(languages.value))
const untouched = computed(() => totals.value.principles + totals.value.languages === 0)
const hits = computed(() => findPrinciples(languages.value, topics.value, needle.value))
const finding = computed(() => needle.value.trim().length > 0)
const exampleProject = computed(() => consoleStore.projects[0]?.label ?? null)
const managing = computed(() => route.query['view'] === 'manage' && !routeSetId.value)
const movingTopic = computed(() => topics.value.find((topic) => topic.id === pending.value?.topicId)?.name ?? '')

watch(
  () => route.fullPath,
  () => {
    writing.value = null
  }
)

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`
}

async function loadLibrary(): Promise<void> {
  loadFailed.value = false
  const ok = await run(async () => {
    await store.load()
    return true
  })
  if (ok === null) loadFailed.value = true
}

usePrincipleStream(() => {
  if (!dirty.value) void store.load().catch(() => undefined)
})

function openSet(setId: PrincipleSetId): void {
  void router.push({ name: 'principles', params: { setId } })
}

function openPrinciple(setId: PrincipleSetId, principleId: PrincipleId): void {
  void router.push({ name: 'principles', params: { setId }, query: { principle: principleId } })
}

function followMoved(setId: PrincipleSetId, principleId: PrincipleId): void {
  if (routePrincipleId.value !== principleId || routeSetId.value === setId) return
  void router.replace({ name: 'principles', params: { setId }, query: { principle: principleId } })
}

function focusColumn(setId: PrincipleSetId | null): void {
  const owner = language.value
  if (!owner) return
  if (setId === owner.language.id) {
    void router.push({ name: 'principles', params: { setId }, query: { focus: 'language' } })
    return
  }
  openSet(setId ?? owner.language.id)
}

function write(setId: PrincipleSetId | null, topicId: PrincipleTopicId | null): void {
  writing.value = { edited: false, setId, topicId }
}

function edit(): void {
  writing.value = { edited: true, setId: routeSetId.value, topicId: null }
}

function stopWriting(): void {
  guard(() => {
    writing.value = null
  })
}

function showSaved(setId: PrincipleSetId, principleId: PrincipleId): void {
  writing.value = null
  dirty.value = false
  openPrinciple(setId, principleId)
}

function move(setId: PrincipleSetId, principleId: PrincipleId, target: MoveTarget): void {
  const from = store.setById(setId)
  const principle = from?.principles.find((candidate) => candidate.id === principleId)
  if (from && principle) request(principle, from, target)
}

function showSet(saved: PrincipleSet): void {
  setDialog.value = null
  if (saved.id !== routeSetId.value) openSet(saved.id)
}

async function confirmDeletePrinciple(): Promise<void> {
  const set = routeSet.value
  const target = selectedPrinciple.value
  deletingPrinciple.value = false
  if (!set || !target) return
  const ok = await run(async () => {
    await store.removePrinciple(set.id, target.id)
    return true
  }, 'Principle deleted.')
  if (ok) openSet(set.id)
}

onBeforeRouteLeave(() => askToLeave())
onBeforeRouteUpdate(() => askToLeave())

onMounted(() => void loadLibrary())
</script>

<template>
  <div class="relative flex min-h-0 flex-1 flex-col bg-canvas">
    <Teleport to="#app-header-extra">
      <div class="flex min-w-0 items-center gap-3" data-page-header>
        <span class="h-5 w-px shrink-0 bg-border-strong" aria-hidden="true" />
        <h1 class="flex min-w-0 items-center gap-2 text-title font-semibold tracking-[-0.01em] text-text">
          <span class="h-3 w-[3px] shrink-0 rounded-full bg-accent" aria-hidden="true" />
          <span class="truncate">Library</span>
        </h1>
      </div>
    </Teleport>

    <div class="page-column shrink-0 pt-4">
      <LibrarySubNav active="principles" />
    </div>

    <main class="page-column page-scroll @container/principles flex min-h-0 flex-1 flex-col pb-20 pt-6" aria-label="Principles">
      <div
        v-if="!loaded && !loadFailed"
        class="flex flex-col gap-3 rounded-card border border-border bg-surface p-6"
        role="status"
        aria-busy="true"
        aria-label="Loading principles"
        data-testid="principles-loading"
      >
        <span class="sr-only">Loading principles…</span>
        <span class="skeleton h-7 w-48 rounded-control" aria-hidden="true" />
        <span v-for="row in 4" :key="row" class="skeleton h-10 rounded-control" aria-hidden="true" />
      </div>

      <div
        v-else-if="loadFailed && !loaded"
        class="grid place-items-center rounded-card border border-border bg-surface p-8"
        data-testid="principles-error"
      >
        <AppEmptyState
          title="Principles could not be loaded"
          description="Check that Rekall is running, then try again."
        >
          <AppButton size="sm" variant="secondary" data-testid="principles-retry" @click="loadLibrary">
            Retry
          </AppButton>
        </AppEmptyState>
      </div>

      <PrincipleWriteView
        v-else-if="writing"
        :key="writing.edited ? `${selectedPrinciple?.id}:${selectedPrinciple?.updatedAt}` : 'new'"
        :set="writing.edited ? routeSet : null"
        :principle="writing.edited ? selectedPrinciple : null"
        :preset="writing"
        :topics="topics"
        :places="places"
        @dirty="dirty = $event"
        @cancel="stopWriting"
        @saved="showSaved"
      />

      <div v-else-if="routeSetId && !language" data-testid="principles-unknown">
        <AppEmptyState title="This is not in the library" description="Nothing in the library has this address, or it was deleted.">
          <RouterLink :to="{ name: 'principles' }" class="focus-ring rounded-key text-text underline underline-offset-4">
            All principles
          </RouterLink>
        </AppEmptyState>
      </div>

      <PrincipleReadView
        v-else-if="language && routeSet && selectedPrinciple"
        :key="selectedPrinciple.id"
        :general="generalOf(languages)"
        :language="language"
        :set="routeSet"
        :principle="selectedPrinciple"
        :topics="topics"
        :places="places"
        @edit="edit"
        @delete="deletingPrinciple = true"
        @move="move(routeSet.id, selectedPrinciple.id, $event)"
        @write="write"
      />

      <LanguageMapView
        v-else-if="language"
        :key="language.language.id"
        :language="language"
        :topics="topics"
        :focused-id="focusedId"
        :places="places"
        @focus="focusColumn"
        @open="openPrinciple"
        @write="write"
        @move="move"
        @new-framework="setDialog = { parent: language.language }"
        @describe="setDialog = { parent: null, existing: language.language }"
      />

      <ManageLibrary v-else-if="managing" :languages="languages" :topics="topics" />

      <LibraryShelf v-else-if="untouched" :languages="languages" :topics="topics">
        <PrincipleLibraryEmpty
          :project-label="exampleProject"
          @write="write(null, null)"
          @new-language="setDialog = { parent: null }"
        />
      </LibraryShelf>

      <template v-else>
        <div class="mb-4 flex flex-wrap items-center gap-x-3.5 gap-y-2.5">
          <FindField v-model="needle" class="max-w-[420px] flex-[1_1_260px]" placeholder="Find in titles and texts" label="Find a principle" />
          <span v-if="finding" data-testid="principles-summary">
            <strong class="font-semibold text-text">{{ plural(hits.length, 'principle') }}</strong>
            {{ hits.length === 1 ? 'says' : 'say' }} “{{ needle.trim() }}”, in titles and texts
          </span>
          <span v-else data-testid="principles-summary">
            {{ plural(totals.principles, 'principle') }}, {{ plural(totals.languages, 'language') }},
            {{ plural(totals.frameworks, 'framework') }}
          </span>
          <span class="flex-1" />
          <AppButton v-if="finding" variant="ghost" data-testid="principles-clear" @click="needle = ''">Clear</AppButton>
          <RouterLink v-else :to="{ name: 'principles', query: { view: 'manage' } }" class="focus-ring flat-control-feedback inline-flex h-8 items-center gap-2 rounded-control px-3.5 text-text-muted hover:key-slate hover:text-text" data-testid="principles-manage">
            <svg class="size-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M4 20l1-4L16 5l3 3L8 19l-4 1ZM14 7l3 3" />
            </svg>
            Manage
          </RouterLink>
          <AppButton v-if="!finding" variant="ghost" data-testid="principles-new-language" @click="setDialog = { parent: null }">
            <svg class="size-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
            New language
          </AppButton>
          <AppButton variant="primary" data-testid="principles-write" :disabled="languages.length === 0" @click="write(null, null)">
            <svg class="size-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M4 20l1-4L16 5l3 3L8 19l-4 1ZM14 7l3 3" />
            </svg>
            Write a principle
          </AppButton>
        </div>
        <PrincipleFindResults v-if="finding" :hits="hits" @open="openPrinciple" />
        <LibraryShelf v-else :languages="languages" :topics="topics" @new-framework="setDialog = { parent: $event }" />
      </template>
    </main>

    <Transition name="dialog">
      <PrincipleSetDialog
        v-if="setDialog !== null"
        :parent="setDialog.parent"
        :existing="setDialog.existing ?? null"
        @cancel="setDialog = null"
        @saved="showSet"
      />
    </Transition>

    <Transition name="dialog">
      <AppConfirm
        v-if="deletingPrinciple && routeSet && selectedPrinciple"
        :title="`Delete ${selectedPrinciple.title}?`"
        :body="`The principle leaves ${routeSet.name}. This cannot be undone.`"
        :blast="principleDeleteBlast(selectedPrinciple)"
        confirm-label="Delete principle"
        :busy="isRunning"
        @cancel="deletingPrinciple = false"
        @confirm="confirmDeletePrinciple"
      />
    </Transition>

    <Transition name="dialog">
      <MoveConfirm
        v-if="pending"
        :title="pending.principle.title"
        :from="pending.from.name"
        :to="pending.to.name"
        :topic="movingTopic"
        :lines="impact"
        :busy="moving"
        @cancel="cancelMove"
        @confirm="accept"
      />
    </Transition>

    <Transition name="dialog">
      <AppConfirm
        v-if="asking"
        title="Discard your edits?"
        :body="`${writing?.edited ? (selectedPrinciple?.title ?? 'This principle') : 'This new principle'} has changes that are not saved.`"
        blast="the unsaved text is lost"
        confirm-label="Discard"
        @cancel="cancel"
        @confirm="confirm"
      />
    </Transition>
  </div>
</template>
