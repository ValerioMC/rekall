<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, RouterLink, useRoute, useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import AppButton from '@/components/ui/AppButton.vue'
import AppConfirm from '@/components/ui/AppConfirm.vue'
import AppEmptyState from '@/components/ui/AppEmptyState.vue'
import FindField from '@/components/ui/FindField.vue'
import LibrarySubNav from '@/features/diagram/components/LibrarySubNav.vue'
import LanguageMapView from './LanguageMapView.vue'
import LibraryShelf from './LibraryShelf.vue'
import PrincipleDetailView from './PrincipleDetailView.vue'
import PrincipleFindResults from './PrincipleFindResults.vue'
import PrincipleLibraryEmpty from './PrincipleLibraryEmpty.vue'
import PrincipleSetDialog from './PrincipleSetDialog.vue'
import { claimCustomHeader } from '@/composables/useHeaderAnchor'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { useDiscardGuard } from '@/composables/useDiscardGuard'
import { usePrincipleStream } from '@/features/principles/composables/usePrincipleStream'
import { principleDeleteBlast } from '@/features/principles/lib/principle-copy'
import { findPrinciples } from '@/features/principles/lib/principle-find'
import { languageHolding, libraryTotals } from '@/features/principles/lib/principle-library'
import type { PrincipleSet, PrincipleSetInput } from '@/features/principles/model/principles'
import { usePrincipleLibraryStore } from '@/features/principles/store/principleLibrary.store'
import { asPrincipleId, asPrincipleSetId, type PrincipleId, type PrincipleSetId } from '@/model/branded'
import { useConsoleStore } from '@/stores/console.store'
import { useToastStore } from '@/stores/toast.store'

claimCustomHeader()

const route = useRoute()
const router = useRouter()
const store = usePrincipleLibraryStore()
const { sets, topics, languages, loaded } = storeToRefs(store)
const consoleStore = useConsoleStore()
const toast = useToastStore()
const { run, isRunning } = useAsyncAction()

const loadFailed = ref(false)
const needle = ref('')
const setDialog = ref<{ readonly parent: PrincipleSet | null } | null>(null)
const deletingPrinciple = ref(false)
const creatingIn = ref<PrincipleSetId | null>(null)
const mode = ref<'write' | 'read'>('read')
const draftTitle = ref('')
const draftBody = ref('')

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
const creatingSet = computed(() => store.setById(creatingIn.value))
const editedSet = computed(() => creatingSet.value ?? (selectedPrinciple.value ? routeSet.value : null))

const focusedId = computed<PrincipleSetId | null>(() => {
  if (!routeSet.value) return null
  if (routeSet.value.parentId) return routeSet.value.id
  return route.query['focus'] === 'language' ? routeSet.value.id : null
})

const totals = computed(() => libraryTotals(languages.value))
const hits = computed(() => findPrinciples(languages.value, topics.value, needle.value))
const finding = computed(() => needle.value.trim().length > 0)
const exampleProject = computed(() => consoleStore.projects[0]?.label ?? null)

const dirty = computed(() => {
  if (creatingIn.value) return draftTitle.value.trim().length > 0 || draftBody.value.trim().length > 0
  if (mode.value !== 'write' || !selectedPrinciple.value) return false
  return draftTitle.value !== selectedPrinciple.value.title || draftBody.value !== selectedPrinciple.value.bodyMarkdown
})

const { asking, guard, askToLeave, confirm, cancel } = useDiscardGuard(dirty)

function resetDraft(): void {
  draftTitle.value = selectedPrinciple.value?.title ?? ''
  draftBody.value = selectedPrinciple.value?.bodyMarkdown ?? ''
}

watch(
  () => selectedPrinciple.value?.id,
  () => {
    if (creatingIn.value) return
    mode.value = 'read'
    resetDraft()
  },
  { immediate: true }
)

watch(
  () => route.fullPath,
  () => {
    creatingIn.value = null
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

function focusColumn(setId: PrincipleSetId | null): void {
  const owner = language.value
  if (!owner) return
  if (setId === owner.language.id) {
    void router.push({ name: 'principles', params: { setId }, query: { focus: 'language' } })
    return
  }
  openSet(setId ?? owner.language.id)
}

function startNewPrinciple(setId: PrincipleSetId): void {
  creatingIn.value = setId
  draftTitle.value = ''
  draftBody.value = ''
  mode.value = 'write'
}

function switchMode(next: 'write' | 'read'): void {
  if (next === mode.value) return
  if (next === 'read') {
    guard(() => {
      resetDraft()
      mode.value = 'read'
    })
    return
  }
  resetDraft()
  mode.value = 'write'
}

function cancelEdit(): void {
  guard(() => {
    creatingIn.value = null
    resetDraft()
    mode.value = 'read'
  })
}

async function submitSet(input: PrincipleSetInput): Promise<void> {
  const noun = setDialog.value?.parent ? 'Framework' : 'Language'
  const created = await run(() => store.createSet(input), `${noun} created.`)
  if (!created) return
  setDialog.value = null
  openSet(created.id)
}

async function savePrinciple(): Promise<void> {
  const set = editedSet.value
  if (!set) return
  const payload = { title: draftTitle.value.trim(), bodyMarkdown: draftBody.value }
  if (creatingIn.value) {
    const created = await run(() => store.createPrinciple(set.id, payload), 'Principle created.')
    if (!created) return
    creatingIn.value = null
    openPrinciple(set.id, created.id)
    return
  }
  const current = selectedPrinciple.value
  if (!current) return
  const saved = await run(() => store.savePrinciple(set.id, current.id, payload), 'Principle saved.')
  if (saved) mode.value = 'read'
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

function onKeydown(event: KeyboardEvent): void {
  if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 's') return
  if (!creatingIn.value && !(mode.value === 'write' && selectedPrinciple.value)) return
  event.preventDefault()
  if (dirty.value && draftTitle.value.trim().length > 0) void savePrinciple()
  else if (!dirty.value && !creatingIn.value) toast.notify('Nothing to save.')
}

onBeforeRouteLeave(() => askToLeave())
onBeforeRouteUpdate(() => askToLeave())

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
  void loadLibrary()
})

onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
})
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

      <div
        v-else-if="editedSet"
        class="flex min-h-[520px] flex-1 overflow-hidden rounded-card border border-border bg-surface"
      >
        <PrincipleDetailView
          :key="creatingIn ? `new-${editedSet.id}` : selectedPrinciple!.id"
          :set="editedSet"
          :principle="creatingIn ? null : selectedPrinciple"
          :mode="mode"
          :draft-title="draftTitle"
          :draft-body="draftBody"
          :dirty="dirty"
          :saving="isRunning"
          @update:mode="switchMode"
          @update:draft-title="draftTitle = $event"
          @update:draft-body="draftBody = $event"
          @save="savePrinciple"
          @cancel-edit="cancelEdit"
          @delete-principle="deletingPrinciple = true"
        />
      </div>

      <div v-else-if="routeSetId && !language" data-testid="principles-unknown">
        <AppEmptyState title="This is not in the library" description="The language or framework at this address does not exist, or it was deleted.">
          <RouterLink :to="{ name: 'principles' }" class="focus-ring rounded-key text-text underline underline-offset-4">
            All languages
          </RouterLink>
        </AppEmptyState>
      </div>

      <LanguageMapView
        v-else-if="language"
        :key="language.language.id"
        :language="language"
        :topics="topics"
        :focused-id="focusedId"
        @focus="focusColumn"
        @open="openPrinciple"
        @write="startNewPrinciple"
        @new-framework="setDialog = { parent: language.language }"
      />

      <PrincipleLibraryEmpty
        v-else-if="sets.length === 0"
        :project-label="exampleProject"
        @write="setDialog = { parent: null }"
      />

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
          <AppButton v-else variant="primary" data-testid="principles-new-language" @click="setDialog = { parent: null }">
            <svg class="size-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
            New language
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
        :sending="isRunning"
        @cancel="setDialog = null"
        @submit="submitSet"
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
      <AppConfirm
        v-if="asking"
        title="Discard your edits?"
        :body="`${creatingIn ? 'This new principle' : (selectedPrinciple?.title ?? 'This principle')} has changes that are not saved.`"
        blast="the unsaved text is lost"
        confirm-label="Discard"
        @cancel="cancel"
        @confirm="confirm"
      />
    </Transition>
  </div>
</template>
