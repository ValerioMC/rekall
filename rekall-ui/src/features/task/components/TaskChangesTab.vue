<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useRoute, useRouter } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import AppEmptyState from '@/components/ui/AppEmptyState.vue'
import SegmentedControl, { type SegmentOption } from '@/components/ui/SegmentedControl.vue'
import ChangeRepositoryBand from '@/features/commits/components/ChangeRepositoryBand.vue'
import ChangeFileTree from '@/features/commits/components/ChangeFileTree.vue'
import ChangeScopeHeader from '@/features/commits/components/ChangeScopeHeader.vue'
import ChangeScopeTrack from '@/features/commits/components/ChangeScopeTrack.vue'
import ChangedFileSection from '@/features/commits/components/ChangedFileSection.vue'
import { useChangeReview } from '@/features/commits/composables/useChangeReview'
import { useTaskChanges } from '@/features/commits/composables/useTaskChanges'
import {
  otherChanges,
  repositoriesOf,
  reviewFiles,
  scopeGroups,
  scopeOfSource,
  sourcesInScope,
  totalsOf,
  type ReviewFile,
  type StepRef
} from '@/features/commits/lib/change-sources'
import {
  ALL_CHANGES,
  sameScope,
  type ChangeScope,
  type DiffLayout
} from '@/features/commits/model/changeScope'
import { useConsoleStore } from '@/stores/console.store'
import type { Task } from '@/features/catalog/model/catalog'
import type { TaskStepId } from '@/model/branded'

/**
 * The Changes tab: what the sessions changed in the application for this task, read as a review.
 * The track picks what to compare (all changes, a repository, a step, a commit, a working tree), the
 * tree jumps between files and the column is one continuous diff, grouped by repository when the
 * task changed more than one. Viewed is the reader's own mark.
 */
const props = defineProps<{ task: Task }>()

const LAYOUTS: readonly SegmentOption<DiffLayout>[] = [
  { value: 'split', label: 'Split' },
  { value: 'unified', label: 'Unified' }
]
const SCROLL_MARGIN = 12
const LOAD_AHEAD = 800

const route = useRoute()
const router = useRouter()
const store = useConsoleStore()
const { selectedTaskSteps, selectedTaskCommitReferences } = storeToRefs(store)
const review = useChangeReview()

const routedCommit = computed(() => (typeof route.query.commit === 'string' ? route.query.commit : null))
const scope = ref<ChangeScope>(scopeFromRoute())
const { sources, scopedFiles, status, failure, showLoading, reload, trailingBatch, visibleBatches, requestBatch, requestFile } = useTaskChanges(
  () => props.task.id,
  () => selectedTaskCommitReferences.value.map((reference) => reference.id).sort().join(','),
  scope
)
const layout = ref<DiffLayout>('split')
const current = ref<string | null>(null)
const jumpTarget = ref<string | null>(null)
const column = ref<HTMLElement | null>(null)
let programmaticScrollTop: number | undefined

const steps = computed<readonly StepRef[]>(() =>
  selectedTaskSteps.value
    .filter((step) => step.state !== 'DRAFT')
    .map((step, index) => ({ id: step.id, number: index + 1, title: step.title, state: step.state }))
)
const stepNumbers = computed(() => new Map<TaskStepId, number>(steps.value.map((step) => [step.id, step.number])))
const stepTitles = computed(() => new Map<TaskStepId, string>(steps.value.map((step) => [step.id, step.title])))
const groups = computed(() => scopeGroups(sources.value, steps.value))
const repositories = computed(() => repositoriesOf(sources.value))
const severalRepositories = computed(() => repositories.value.length > 1)
const workingTrees = computed(() => sources.value.filter((source) => source.kind === 'working-tree'))
const allFiles = computed(() => reviewFiles(sources.value))
const scopedSources = computed(() => sourcesInScope(sources.value, scope.value))
const scopedById = computed(
  () => new Map<string, ReviewFile>(scopedFiles.value.map((file) => [file.id, file]))
)
const totals = computed(() => totalsOf(scopedFiles.value))
const repositoryTotals = computed(() => new Map(repositories.value.map((repository) => [
  repository.id,
  totalsOf(scopedFiles.value.filter((file) => file.repository.id === repository.id))
])))
const inContextIds = computed(
  () => new Set(selectedTaskCommitReferences.value.filter((reference) => reference.inContext).map((reference) => reference.id))
)
const scopedReference = computed(() => {
  if (scope.value.kind !== 'commit') return null
  const referenceId = scope.value.referenceId
  return selectedTaskCommitReferences.value.find((reference) => reference.id === referenceId) ?? null
})

watch(
  () => props.task.id,
  () => {
    review.reset()
    scope.value = scopeFromRoute()
    jumpTarget.value = null
    current.value = null
  }
)

function scopeFromRoute(): ChangeScope {
  return routedCommit.value === null ? ALL_CHANGES : { kind: 'commit', referenceId: routedCommit.value }
}

function scrollColumn(top: number): void {
  const element = column.value
  if (!element) return
  element.scrollTo({ top })
  programmaticScrollTop = element.scrollTop
}

function selectScope(next: ChangeScope): void {
  if (sameScope(scope.value, next)) return
  scrollColumn(0)
  scope.value = next
  jumpTarget.value = null
  current.value = null
  void nextTick(() => {
    if (jumpTarget.value !== null) return
    current.value = scopedFiles.value[0]?.id ?? null
  })
}

function syncCommitQuery(): void {
  const commit = scope.value.kind === 'commit' ? scope.value.referenceId : undefined
  if (commit === routedCommit.value || (commit === undefined && routedCommit.value === null)) return
  void router.replace({ query: { ...route.query, commit } })
}

watch(routedCommit, (commit) => {
  if (commit !== null) selectScope({ kind: 'commit', referenceId: commit })
})
watch(scope, syncCommitQuery)

function openSource(sourceId: string): void {
  const source = sources.value.find((candidate) => candidate.id === sourceId)
  if (source) selectScope(scopeOfSource(source))
}

function scrollToFile(): void {
  const fileId = jumpTarget.value
  const element = column.value
  if (fileId === null || !element) return
  const target = Array.from(element.querySelectorAll<HTMLElement>('[data-file-id]')).find(
    (section) => section.dataset.fileId === fileId
  )
  if (!target) return
  current.value = fileId
  jumpTarget.value = null
  scrollColumn(target.offsetTop - SCROLL_MARGIN)
}

async function showFile(fileId: string): Promise<void> {
  if (!scopedById.value.has(fileId)) scope.value = ALL_CHANGES
  current.value = fileId
  jumpTarget.value = fileId
  await nextTick()
  if (jumpTarget.value === fileId) requestFile(fileId)
}

watch([visibleBatches, jumpTarget], scrollToFile, { flush: 'post' })

function stepFile(direction: 1 | -1): void {
  const ids = scopedFiles.value.map((file) => file.id)
  const at = current.value === null ? -1 : ids.indexOf(current.value)
  const next = ids[Math.min(Math.max(at + direction, 0), ids.length - 1)]
  if (next !== undefined) void showFile(next)
}

function followScroll(): void {
  const element = column.value
  if (!element) return
  let reached: string | null = null
  for (const section of element.querySelectorAll<HTMLElement>('[data-file-id]')) {
    if (section.offsetTop - SCROLL_MARGIN * 6 <= element.scrollTop) reached = section.dataset.fileId ?? null
  }
  if (reached !== null) current.value = reached
}

function showMoreFilesNearEnd(): void {
  const element = column.value
  const batch = trailingBatch.value
  if (!element || !batch || batch.state) return
  if (element.scrollHeight - element.scrollTop - element.clientHeight > LOAD_AHEAD) return
  requestBatch(batch.start)
}

function onColumnScroll(): void {
  const previousProgrammaticTop = programmaticScrollTop
  programmaticScrollTop = undefined
  if (column.value?.scrollTop === previousProgrammaticTop) return
  if (jumpTarget.value === null) followScroll()
  showMoreFilesNearEnd()
}

function reloadChanges(): void {
  current.value = null
  jumpTarget.value = null
  void reload()
}

const KEY_ACTIONS: Readonly<Record<string, () => void>> = {
  j: () => stepFile(1),
  k: () => stepFile(-1),
  u: () => (layout.value = layout.value === 'split' ? 'unified' : 'split'),
  a: () => selectScope(ALL_CHANGES),
  v: () => {
    if (current.value !== null) review.toggleViewed(current.value)
  }
}

function onKey(event: KeyboardEvent): void {
  if (event.metaKey || event.ctrlKey || event.altKey) return
  const target = event.target
  if (target instanceof HTMLElement && target.closest('input, textarea, select, [contenteditable="true"]')) return
  KEY_ACTIONS[event.key]?.()
}

onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col" data-testid="task-changes-tab">
    <div v-if="status === 'loading'" class="flex-1 px-6 py-5" data-testid="changes-loading">
      <p role="status" class="text-small text-text-subtle"><span v-if="showLoading">Loading changes…</span></p>
    </div>

    <div v-else-if="status === 'failed'" class="grid flex-1 place-items-center px-6" data-testid="changes-failed">
      <div class="flex flex-col items-center gap-3 text-center">
        <p class="text-body font-medium text-text">The changes could not be read.</p>
        <p class="max-w-md text-small text-text-muted">{{ failure }}</p>
        <AppButton size="sm" @click="reloadChanges">Try again</AppButton>
      </div>
    </div>

    <div v-else-if="sources.length === 0" class="px-6 py-8" data-testid="changes-empty">
      <AppEmptyState title="Nothing has changed yet" description="Log a commit against this task, or let a session work on it: its commits and the files it is writing appear here.">
        <AppButton size="sm" @click="reloadChanges">Reload</AppButton>
      </AppEmptyState>
    </div>

    <template v-else>
      <div class="flex h-13 shrink-0 items-center gap-3 border-b border-border px-6">
        <ChangeScopeTrack
          :scope="scope"
          :repositories="repositories"
          :groups="groups"
          :working-trees="workingTrees"
          :in-context="inContextIds"
          class="min-w-0"
          @select="selectScope"
        />
        <span class="flex-1" />
        <p class="hidden items-center gap-3 text-caption text-text-subtle @5xl/task:flex">
          <span><kbd>j</kbd> <kbd>k</kbd> files</span>
          <span><kbd>v</kbd> viewed</span>
          <span><kbd>u</kbd> layout</span>
        </p>
        <AppButton variant="quiet" size="sm" data-testid="changes-reload" @click="reloadChanges">Reload</AppButton>
        <SegmentedControl v-model="layout" :options="LAYOUTS" label="Diff layout" size="sm" />
      </div>

      <div class="grid min-h-0 flex-1 grid-cols-[20.5rem_minmax(0,1fr)]">
        <ChangeFileTree
          :files="allFiles"
          :in-scope="scopedById"
          :viewed="review.viewed.value"
          :current="current"
          @select="showFile"
        />
        <div
          ref="column"
          class="relative min-h-0 overflow-auto bg-canvas"
          data-testid="changes-column"
          @scroll.passive="onColumnScroll"
        >
          <ChangeScopeHeader
            :scope="scope"
            :sources="scopedSources"
            :totals="totals"
            :repository-count="repositories.length"
            :step-titles="stepTitles"
            :step-numbers="stepNumbers"
            :reference="scopedReference"
          />
          <p
            v-if="scopedFiles.length === 0"
            class="px-6 py-8 text-small text-text-subtle"
            data-testid="changes-scope-empty"
          >
            This change has no file to show.
          </p>
          <template v-for="batch in visibleBatches" :key="batch.start">
            <div v-if="batch.state?.kind === 'ready'" class="last:[&>section:last-child]:mb-10">
              <template v-for="(file, index) in batch.state.files" :key="file.id">
                <ChangeRepositoryBand
                  v-if="severalRepositories && ((index === 0 && !batch.continuesPrevious) || file.repository.id !== scopedFiles[batch.start + index - 1]?.repository.id)"
                  :repository="file.repository"
                  :totals="repositoryTotals.get(file.repository.id)!"
                />
                <ChangedFileSection
                  :file="file"
                  :layout="layout"
                  :scope="scope"
                  :viewed="review.isViewed(file.id)"
                  :shut="review.isShut(file.id)"
                  :current="current === file.id"
                  :other-changes="
                    scope.kind === 'commit' || scope.kind === 'working-tree'
                      ? otherChanges(file, sources, scopedSources)
                      : []
                  "
                  :step-numbers="stepNumbers"
                  @toggle-viewed="review.toggleViewed(file.id)"
                  @toggle-shut="review.toggleShut(file.id)"
                  @open-source="openSource"
                />
              </template>
            </div>
            <div v-else class="mx-6 mb-10 mt-5 flex min-h-8 items-center justify-center gap-3">
              <p v-if="batch.state?.kind === 'pending'" role="status" class="text-small text-text-subtle" data-testid="changes-batch-loading">
                Loading file diffs…
              </p>
              <div v-else-if="batch.state?.kind === 'failed'" class="flex flex-wrap items-center justify-center gap-3" data-testid="changes-batch-failed">
                <p role="alert" class="text-small text-text-muted">{{ batch.state.message }}</p>
                <AppButton size="sm" @click="requestBatch(batch.start)">Try again</AppButton>
              </div>
              <div v-else data-testid="changes-show-more">
                <AppButton size="sm" @click="requestBatch(batch.start)">Show {{ batch.size }} more {{ batch.size === 1 ? 'file' : 'files' }}</AppButton>
              </div>
            </div>
          </template>
        </div>
      </div>
    </template>
  </div>
</template>
