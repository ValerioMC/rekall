<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, RouterLink } from 'vue-router'
import { storeToRefs } from 'pinia'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppConfirm from '@/components/ui/AppConfirm.vue'
import AppEmptyState from '@/components/ui/AppEmptyState.vue'
import AppField from '@/components/ui/AppField.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppModeToggle from '@/components/ui/AppModeToggle.vue'
import { AsyncMarkdownEditor as AppMarkdownEditor } from '@/components/ui/AsyncMarkdownEditor'
import ProjectPrinciplesRail from './ProjectPrinciplesRail.vue'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { useDiscardGuard } from '@/composables/useDiscardGuard'
import { usePrincipleStream } from '@/features/principles/composables/usePrincipleStream'
import { excerptOf, formatCount } from '@/features/principles/lib/principle-copy'
import {
  PRINCIPLE_BODY_MAX,
  PRINCIPLE_TITLE_MAX,
  type PrincipleGroup,
  type PrincipleView
} from '@/features/principles/model/principles'
import { usePrincipleLibraryStore } from '@/features/principles/store/principleLibrary.store'
import { useProjectPrinciplesStore } from '@/features/principles/store/projectPrinciples.store'
import type { Project } from '@/features/catalog/model/catalog'
import type { PrincipleId, PrincipleSetId } from '@/model/branded'

const props = defineProps<{
  project: Pick<Project, 'id' | 'title'>
}>()

const libraryStore = usePrincipleLibraryStore()
const projectStore = useProjectPrinciplesStore()
const { sets } = storeToRefs(libraryStore)
const { run, isRunning } = useAsyncAction()

const savingChoice = ref(false)
const creatingOwn = ref(false)
const editingOwnId = ref<PrincipleId | null>(null)
const ownMode = ref<'write' | 'read'>('read')
const draftTitle = ref('')
const draftBody = ref('')
const deletingOwn = ref<PrincipleView | null>(null)
const expandedApplied = ref<Set<PrincipleId>>(new Set())

const current = computed(() => projectStore.principlesOf(props.project.id))
const totalCount = computed(() => projectStore.countOf(props.project.id))
const ownPrinciples = computed<readonly PrincipleView[]>(() => {
  const group = current.value.groups.find((candidate) => candidate.origin.kind === 'PROJECT')
  return group?.principles ?? []
})
const selectedOwn = computed<PrincipleView | null>(() =>
  ownPrinciples.value.find((candidate) => candidate.id === editingOwnId.value) ?? null
)
const showingOwnEditor = computed(() => creatingOwn.value || selectedOwn.value !== null)

const dirty = computed(() => {
  if (creatingOwn.value) {
    return draftTitle.value.trim().length > 0 || draftBody.value.trim().length > 0
  }
  if (ownMode.value !== 'write' || !selectedOwn.value) return false
  return draftTitle.value !== selectedOwn.value.title || draftBody.value !== selectedOwn.value.bodyMarkdown
})

const { asking, guard, askToLeave, confirm, cancel } = useDiscardGuard(dirty)

const bodyLength = computed(() => draftBody.value.length)
const overLimit = computed(() => bodyLength.value > PRINCIPLE_BODY_MAX)
const canSaveOwn = computed(
  () => draftTitle.value.trim().length > 0 && !overLimit.value && (creatingOwn.value || dirty.value)
)

function groupKey(group: PrincipleGroup): string {
  return group.origin.kind === 'SET' ? `set-${group.origin.id}` : 'project-own'
}

function groupTitle(group: PrincipleGroup): string {
  return group.origin.kind === 'SET' ? group.origin.name : `${props.project.title}’s own`
}

function groupBadge(group: PrincipleGroup): string {
  if (group.origin.kind === 'PROJECT') return 'Own'
  return group.origin.adopted ? 'Whole set' : 'Picked'
}

function groupCharacters(group: PrincipleGroup): number {
  return group.principles.reduce((sum, principle) => sum + principle.bodyMarkdown.length, 0)
}

function toggleApplied(id: PrincipleId): void {
  const next = new Set(expandedApplied.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  expandedApplied.value = next
}

async function loadAll(): Promise<void> {
  await run(() =>
    Promise.all([
      libraryStore.load(),
      projectStore.load(props.project.id)
    ])
  )
}

watch(
  () => props.project.id,
  () => {
    creatingOwn.value = false
    editingOwnId.value = null
    expandedApplied.value = new Set()
    void loadAll()
  },
  { immediate: true }
)

usePrincipleStream((event) => {
  if (event.projectId === null) void libraryStore.load().catch(() => undefined)
  if (!dirty.value) void projectStore.applyEvent(event.projectId, props.project.id).catch(() => undefined)
})

async function saveChoice(nextSetIds: readonly PrincipleSetId[], nextPrincipleIds: readonly PrincipleId[]): Promise<void> {
  savingChoice.value = true
  try {
    await run(() =>
      projectStore.replaceAdoption(props.project.id, {
        setIds: nextSetIds,
        principleIds: nextPrincipleIds,
        leftOutIds: current.value.leftOutIds
      })
    )
  } finally {
    savingChoice.value = false
  }
}

function toggleSet(setId: PrincipleSetId, adopt: boolean): void {
  const nextSetIds = adopt
    ? [...new Set([...current.value.setIds, setId])]
    : current.value.setIds.filter((id) => id !== setId)
  void saveChoice(nextSetIds, current.value.principleIds)
}

function togglePrinciple(principleId: PrincipleId, pick: boolean): void {
  const nextPrincipleIds = pick
    ? [...new Set([...current.value.principleIds, principleId])]
    : current.value.principleIds.filter((id) => id !== principleId)
  void saveChoice(current.value.setIds, nextPrincipleIds)
}

function startNewOwn(): void {
  guard(() => {
    editingOwnId.value = null
    creatingOwn.value = true
    draftTitle.value = ''
    draftBody.value = ''
    ownMode.value = 'write'
  })
}

function openOwn(id: PrincipleId, startInWrite = false): void {
  guard(() => {
    const target = ownPrinciples.value.find((candidate) => candidate.id === id)
    if (!target) return
    creatingOwn.value = false
    editingOwnId.value = id
    draftTitle.value = target.title
    draftBody.value = target.bodyMarkdown
    ownMode.value = startInWrite ? 'write' : 'read'
  })
}

function closeOwnEditor(): void {
  guard(() => {
    creatingOwn.value = false
    editingOwnId.value = null
  })
}

function switchOwnMode(next: 'write' | 'read'): void {
  if (next === ownMode.value) return
  if (next === 'read') {
    guard(() => {
      if (selectedOwn.value) {
        draftTitle.value = selectedOwn.value.title
        draftBody.value = selectedOwn.value.bodyMarkdown
      }
      ownMode.value = 'read'
    })
    return
  }
  if (selectedOwn.value) {
    draftTitle.value = selectedOwn.value.title
    draftBody.value = selectedOwn.value.bodyMarkdown
  }
  ownMode.value = 'write'
}

async function saveOwn(): Promise<void> {
  const payload = { title: draftTitle.value.trim(), bodyMarkdown: draftBody.value }
  if (creatingOwn.value) {
    const created = await run(() => projectStore.createOwn(props.project.id, payload), 'Principle added.')
    if (!created) return
    creatingOwn.value = false
    editingOwnId.value = null
    return
  }
  if (!selectedOwn.value) return
  const saved = await run(
    () => projectStore.updateOwn(props.project.id, selectedOwn.value!.id, payload),
    'Principle saved.'
  )
  if (saved) ownMode.value = 'read'
}

async function confirmDeleteOwn(): Promise<void> {
  const target = deletingOwn.value
  deletingOwn.value = null
  if (!target) return
  const ok = await run(async () => {
    await projectStore.removeOwn(props.project.id, target.id)
    return true
  }, 'Principle deleted.')
  if (ok && editingOwnId.value === target.id) {
    editingOwnId.value = null
  }
}

function onKeydown(event: KeyboardEvent): void {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
    if (showingOwnEditor.value && (creatingOwn.value || ownMode.value === 'write')) {
      event.preventDefault()
      if (canSaveOwn.value) void saveOwn()
    }
  }
}

window.addEventListener('keydown', onKeydown)
onUnmounted(() => window.removeEventListener('keydown', onKeydown))
onBeforeRouteLeave(() => askToLeave())
</script>

<template>
  <div
    class="@container/project-principles flex min-h-0 flex-1 overflow-hidden rounded-card border border-border bg-surface @max-[42rem]/project-principles:flex-col"
    data-testid="project-principles-tab"
  >
    <ProjectPrinciplesRail
      :project-title="project.title"
      :sets="sets"
      :adopted-set-ids="current.setIds"
      :picked-principle-ids="current.principleIds"
      :own-principles="ownPrinciples"
      :selected-own-id="editingOwnId"
      :saving-choice="savingChoice"
      @toggle-set="toggleSet"
      @toggle-principle="togglePrinciple"
      @new-own="startNewOwn"
      @select-own="openOwn($event)"
    />

    <Transition name="route-pane" @leave="(_element, done) => done()">
      <section
        v-if="showingOwnEditor"
        :key="creatingOwn ? 'new-own' : `own-${editingOwnId}`"
        class="flex min-h-0 min-w-0 flex-1 flex-col bg-canvas"
        :aria-label="creatingOwn ? `New principle of ${project.title}` : (selectedOwn?.title ?? 'Own principle')"
      >
        <header class="flex shrink-0 flex-wrap items-start justify-between gap-3 border-b border-border px-6 py-4">
          <div class="min-w-0 flex-1">
            <h2 class="truncate text-heading font-semibold tracking-[-0.015em] text-text" data-testid="own-editor-heading">
              {{ creatingOwn ? `New principle of ${project.title}` : selectedOwn?.title }}
            </h2>
            <p class="mt-1 text-small text-text-muted">Not shared: it stays in this project.</p>
          </div>

          <div class="flex shrink-0 items-center gap-2">
            <AppModeToggle
              v-if="!creatingOwn"
              :model-value="ownMode"
              testid-prefix="own-mode"
              @update:model-value="switchOwnMode"
            />
            <AppButton
              v-if="!creatingOwn && selectedOwn"
              size="icon"
              variant="danger-quiet"
              aria-label="Delete principle"
              title="Delete principle"
              data-testid="own-delete"
              @click="deletingOwn = selectedOwn"
            >
              <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12M10.5 10.5v5M13.5 10.5v5" />
              </svg>
            </AppButton>
            <AppButton size="sm" variant="ghost" data-testid="own-back" @click="closeOwnEditor">
              Back to list
            </AppButton>
          </div>
        </header>

        <div class="min-h-0 flex-1 overflow-y-auto px-6 py-5">
          <Transition name="fade-quick" @leave="(_element, done) => done()">
            <div v-if="creatingOwn || ownMode === 'write'" key="write" class="flex min-h-full flex-col gap-4">
              <AppField label="Title" required>
                <template #default="{ fieldId }">
                  <AppInput
                    :id="fieldId"
                    v-model="draftTitle"
                    placeholder="How to…"
                    :maxlength="PRINCIPLE_TITLE_MAX"
                    data-testid="own-title-input"
                  />
                </template>
              </AppField>

              <div class="flex min-h-0 flex-1 flex-col gap-1.5">
                <span class="text-caption font-medium text-text-muted">Text, in markdown</span>
                <div class="min-h-[320px] flex-1">
                  <AppMarkdownEditor
                    v-model="draftBody"
                    height="360px"
                    placeholder="State the rule, then why, then an example."
                  />
                </div>
              </div>

              <div class="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
                <div class="min-w-0 flex-1">
                  <p
                    class="font-mono text-caption tabular-nums"
                    :class="overLimit ? 'text-danger' : 'text-text-subtle'"
                  >
                    {{ formatCount(bodyLength) }} of {{ formatCount(PRINCIPLE_BODY_MAX) }} characters
                  </p>
                  <p class="mt-0.5 text-caption text-text-muted">
                    Only {{ project.title }} receives it, from its next session.
                  </p>
                </div>
                <div class="flex shrink-0 items-center gap-2">
                  <AppButton size="md" variant="ghost" data-testid="own-cancel" @click="closeOwnEditor">
                    Cancel
                  </AppButton>
                  <AppButton
                    size="md"
                    variant="primary"
                    :disabled="!canSaveOwn"
                    :loading="isRunning"
                    title="Save (⌘S)"
                    data-testid="own-save"
                    @click="saveOwn"
                  >
                    Save
                  </AppButton>
                </div>
              </div>
            </div>

            <div v-else key="read" class="min-h-0">
              <AppMarkdownEditor :model-value="selectedOwn?.bodyMarkdown ?? ''" readonly />
            </div>
          </Transition>
        </div>
      </section>

      <section
        v-else
        key="applied-list"
        class="flex min-h-0 min-w-0 flex-1 flex-col bg-canvas"
        :aria-label="`What applies to ${project.title}`"
      >
        <header class="shrink-0 border-b border-border px-6 py-4">
          <h2 class="text-heading font-semibold tracking-[-0.015em] text-text">
            What applies to {{ project.title }}
          </h2>
          <p v-if="totalCount > 0" class="mt-1 text-small text-text-muted" data-testid="project-principles-summary">
            <strong class="font-semibold text-text">
              {{ formatCount(totalCount) }} {{ totalCount === 1 ? 'principle' : 'principles' }},
              {{ formatCount(current.totalCharacters) }} characters
            </strong>
            loaded in full by every session of {{ project.title }}.
          </p>
          <p v-else class="mt-1 text-small text-text-muted" data-testid="project-principles-summary">
            Sessions of {{ project.title }} receive no principles.
          </p>
        </header>

        <div class="min-h-0 flex-1 overflow-y-auto px-6 py-5">
          <div v-if="current.groups.length === 0" class="grid min-h-full place-items-center">
            <div class="w-full max-w-md rounded-card border border-dashed border-border bg-surface p-8">
              <AppEmptyState
                :title="`Nothing applies to ${project.title} yet`"
                :description="
                  sets.length > 0
                    ? 'Adopt a set or pick a principle on the left, or write one of its own.'
                    : 'Write one of its own on the left, or write a set in the library first.'
                "
              />
            </div>
          </div>

          <div v-else class="space-y-5">
            <section
              v-for="group in current.groups"
              :key="groupKey(group)"
              class="overflow-hidden rounded-card border border-border bg-surface"
              :data-testid="`applied-group-${groupKey(group)}`"
            >
              <header class="flex items-center gap-2.5 border-b border-border bg-canvas px-4 py-2.5">
                <h3 class="min-w-0 flex-1 truncate text-body font-semibold text-text">
                  {{ groupTitle(group) }}
                </h3>
                <AppBadge :tone="group.origin.kind === 'PROJECT' ? 'accent' : 'neutral'">
                  {{ groupBadge(group) }}
                </AppBadge>
                <span class="font-mono text-caption tabular-nums text-text-subtle">
                  {{ formatCount(groupCharacters(group)) }}
                </span>
              </header>

              <div class="divide-y divide-border">
                <div v-for="principle in group.principles" :key="principle.id" :data-testid="`applied-principle-${principle.id}`">
                  <button
                    type="button"
                    class="focus-ring flat-control-feedback flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-left transition-colors duration-(--motion-quick) hover:bg-surface-hover"
                    :aria-expanded="expandedApplied.has(principle.id)"
                    :data-testid="`applied-toggle-${principle.id}`"
                    @click="toggleApplied(principle.id)"
                  >
                    <svg
                      class="size-3.5 shrink-0 text-text-subtle transition-transform duration-(--motion-quick) ease-out"
                      :class="expandedApplied.has(principle.id) ? 'rotate-90' : ''"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.7"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M9 6l6 6-6 6" />
                    </svg>
                    <span class="min-w-0 flex-1">
                      <span class="block truncate text-body font-medium text-text">{{ principle.title }}</span>
                      <span v-if="excerptOf(principle.bodyMarkdown)" class="mt-0.5 block truncate text-small text-text-muted">
                        {{ excerptOf(principle.bodyMarkdown) }}
                      </span>
                    </span>
                    <span class="shrink-0 font-mono text-caption tabular-nums text-text-subtle">
                      {{ formatCount(principle.bodyMarkdown.length) }}
                    </span>
                  </button>

                  <Transition name="fade-quick" @leave="(_element, done) => done()">
                    <div v-if="expandedApplied.has(principle.id)" class="border-t border-border bg-canvas px-5 py-4">
                      <AppMarkdownEditor :model-value="principle.bodyMarkdown" readonly compact />

                      <div class="mt-3 flex items-center justify-end gap-3 border-t border-border pt-3">
                        <RouterLink
                          v-if="group.origin.kind === 'SET'"
                          :to="{ name: 'principles', params: { setId: group.origin.id }, query: { principle: principle.id } }"
                          class="focus-ring inline-flex items-center gap-1.5 rounded-key text-caption font-medium text-accent hover:underline"
                          :data-testid="`edit-in-library-${principle.id}`"
                        >
                          Edit in the library
                          <svg class="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                            <path d="M5 12h14M13 6l6 6-6 6" />
                          </svg>
                        </RouterLink>
                        <template v-else>
                          <AppButton size="sm" variant="secondary" :data-testid="`edit-own-${principle.id}`" @click="openOwn(principle.id, true)">
                            Edit
                          </AppButton>
                          <AppButton size="sm" variant="danger-quiet" :data-testid="`delete-own-${principle.id}`" @click="deletingOwn = principle">
                            Delete
                          </AppButton>
                        </template>
                      </div>
                    </div>
                  </Transition>
                </div>
              </div>
            </section>
          </div>
        </div>
      </section>
    </Transition>

    <Transition name="dialog">
      <AppConfirm
        v-if="deletingOwn"
        :title="`Delete ${deletingOwn.title}?`"
        :body="`This principle leaves ${project.title}. This cannot be undone.`"
        :blast="`${project.title} loses it from its next session.`"
        confirm-label="Delete principle"
        :busy="isRunning"
        @cancel="deletingOwn = null"
        @confirm="confirmDeleteOwn"
      />
    </Transition>

    <Transition name="dialog">
      <AppConfirm
        v-if="asking"
        title="Discard your edits?"
        :body="`${creatingOwn ? 'This new principle' : (selectedOwn?.title ?? 'This principle')} has changes that are not saved.`"
        blast="the unsaved text is lost"
        confirm-label="Discard"
        @cancel="cancel"
        @confirm="confirm"
      />
    </Transition>
  </div>
</template>
