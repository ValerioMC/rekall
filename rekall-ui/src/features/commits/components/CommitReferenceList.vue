<script setup lang="ts">
import { computed, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { useRouter } from 'vue-router'
import { relativeTime } from '@/common/format/relative-time'
import { repositoryNameOf } from '@/features/commits/lib/repository-name'
import CommitContextToggle from '@/features/commits/components/CommitContextToggle.vue'
import AppConfirm from '@/components/ui/AppConfirm.vue'
import CloseGlyph from '@/components/ui/CloseGlyph.vue'
import { useConsoleStore } from '@/stores/console.store'
import { useAsyncAction } from '@/composables/useAsyncAction'
import type { CommitReference } from '@/features/commits/model/commitReference'

const props = withDefaults(
  defineProps<{
    references: readonly CommitReference[]
    /** Show which step each row belongs to. Off inside a step's own detail, where it's implied. */
    showStepTag?: boolean
    dense?: boolean
  }>(),
  { showStepTag: false, dense: false }
)

interface RepositoryGroup {
  readonly key: string
  readonly name: string
  readonly references: readonly CommitReference[]
}

const router = useRouter()
const store = useConsoleStore()
const { selectedTask } = storeToRefs(store)
const { run } = useAsyncAction()

const deletingReference = ref<CommitReference | null>(null)

const ownRepositoryName = computed(() => repositoryNameOf(selectedTask.value?.projectRepoFolder ?? null))

/** One group per repository the commits come from, the project's own folder first; a single group needs no heading. */
const groups = computed<readonly RepositoryGroup[]>(() => {
  const byRepository = new Map<string, { name: string; references: CommitReference[] }>()
  for (const reference of props.references) {
    const key = reference.componentId ?? 'project'
    const name = reference.componentName ?? ownRepositoryName.value
    const entry = byRepository.get(key) ?? { name, references: [] }
    entry.references.push(reference)
    byRepository.set(key, entry)
  }
  const ordered = [...byRepository].map(([key, entry]) => ({ key, ...entry }))
  return ordered.sort((a, b) => Number(b.key === 'project') - Number(a.key === 'project'))
})
const several = computed(() => groups.value.length > 1)
const rowSpacing = computed(() =>
  props.dense ? 'py-0 [--dot-y:9.5px] @min-[30rem]:[--dot-y:14px]' : 'py-1 [--dot-y:13.5px] @min-[30rem]:[--dot-y:18px]'
)

function openInChanges(reference: CommitReference): void {
  void router.push({ name: 'task', params: { id: reference.taskId, tab: 'changes' }, query: { commit: reference.id } })
}

function beginDelete(reference: CommitReference): void {
  deletingReference.value = reference
}

async function confirmDelete(): Promise<void> {
  const reference = deletingReference.value
  if (!reference) return
  await run(() => store.deleteCommitReference(reference.id), 'Commit reference deleted')
  deletingReference.value = null
}
</script>

<template>
  <section v-for="group in groups" :key="group.key" class="min-w-0" data-testid="commit-reference-group">
    <p
      v-if="several"
      class="mt-2.5 flex items-center gap-1.5 px-1.5 pb-0.5 text-caption font-medium text-text-muted first:mt-1"
      data-testid="commit-reference-repository"
    >
      <svg class="size-3 shrink-0 text-text-subtle" viewBox="0 0 14 14" fill="none" aria-hidden="true">
        <path
          d="M3 2.5h6.2A1.8 1.8 0 0 1 11 4.3v7.2H4.8A1.8 1.8 0 0 1 3 9.7V2.5Z"
          stroke="currentColor"
          stroke-width="1.3"
          stroke-linejoin="round"
        />
        <path d="M3 9.7a1.8 1.8 0 0 1 1.8-1.8H11" stroke="currentColor" stroke-width="1.3" />
      </svg>
      <span class="min-w-0 flex-1 truncate">{{ group.name }}</span>
      <span class="shrink-0 font-normal text-text-subtle">{{ group.references.length }}</span>
    </p>
    <ul class="@container min-w-0" data-testid="commit-reference-list">
      <li
        v-for="(reference, index) in group.references"
        :key="reference.id"
        class="group/commit relative min-w-0 rounded-control border border-transparent px-1.5 transition-colors focus-within:border-border focus-within:bg-surface-raised hover:border-border hover:bg-surface-raised"
        :class="rowSpacing"
        data-testid="commit-reference-row"
      >
        <span
          v-if="index > 0"
          class="pointer-events-none absolute -top-px left-[12.25px] h-(--dot-y) w-[1.5px] bg-border-strong"
          aria-hidden="true"
          data-testid="commit-rail-above"
        />
        <span
          v-if="index < group.references.length - 1"
          class="pointer-events-none absolute -bottom-px left-[12.25px] top-[calc(var(--dot-y)-1px)] w-[1.5px] bg-border-strong"
          aria-hidden="true"
          data-testid="commit-rail-below"
        />
        <div class="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] grid-rows-[auto_22px] gap-x-2 @min-[30rem]:grid-rows-1 @min-[30rem]:items-center">
          <button
            type="button"
            class="focus-ring col-start-1 row-span-2 row-start-1 grid min-w-0 grid-cols-[14px_minmax(0,1fr)] grid-rows-[auto_22px] gap-x-2 gap-y-[3px] rounded-key text-left @min-[30rem]:row-span-1 @min-[30rem]:h-[26px] @min-[30rem]:grid-cols-[14px_auto_minmax(0,1fr)_auto] @min-[30rem]:grid-rows-1 @min-[30rem]:items-center"
            title="Read this commit in the Changes tab"
            data-testid="commit-reference-open"
            @click="openInChanges(reference)"
          >
            <span
              class="relative z-10 col-start-1 row-start-1 mt-[3px] size-[11px] justify-self-center rounded-full border-[1.5px] transition-colors @min-[30rem]:mt-0 @min-[30rem]:self-center"
              :class="
                reference.inContext
                  ? 'border-anchor bg-anchor'
                  : 'border-border-strong bg-canvas group-hover/commit:border-accent'
              "
              aria-hidden="true"
              data-testid="commit-reference-dot"
            />

            <span
              class="col-start-2 row-start-1 line-clamp-2 min-w-0 text-small leading-[17px] text-text @min-[30rem]:col-start-3 @min-[30rem]:block @min-[30rem]:truncate @min-[30rem]:[-webkit-line-clamp:unset]"
              :title="reference.comment"
              data-testid="commit-reference-message"
            >
              {{ reference.comment }}
            </span>

            <span class="col-start-2 row-start-2 flex min-w-0 items-center gap-2 @min-[30rem]:contents">
              <span
                class="shrink-0 rounded-control border border-border-strong bg-surface px-1.5 font-mono text-micro leading-[18px] text-accent @min-[30rem]:col-start-2 @min-[30rem]:row-start-1"
                data-testid="commit-reference-hash"
              >
                {{ reference.commitHash.slice(0, 7) }}
              </span>

              <span
                v-if="showStepTag && reference.stepTitle"
                class="min-w-0 max-w-28 shrink truncate rounded-key border border-border-strong px-1.5 text-micro leading-4 text-text-muted @min-[30rem]:hidden"
                :title="reference.stepTitle"
                data-testid="commit-reference-step-tag"
              >
                {{ reference.stepTitle }}
              </span>
              <span
                v-else-if="showStepTag"
                class="shrink-0 rounded-key border border-dashed border-border-strong px-1.5 text-micro leading-4 text-text-subtle @min-[30rem]:hidden"
                data-testid="commit-reference-step-tag"
              >
                task
              </span>

              <span class="shrink-0 whitespace-nowrap text-micro text-text-subtle @min-[30rem]:col-start-4 @min-[30rem]:row-start-1">
                {{ relativeTime(reference.createdAt) }}
              </span>
            </span>
          </button>

          <span class="col-start-2 row-start-2 flex items-center gap-1 @min-[30rem]:row-start-1">
            <CommitContextToggle :reference="reference" />

            <button
              type="button"
              class="focus-ring hit-target relative grid size-5 shrink-0 place-items-center rounded-full text-text-subtle opacity-0 transition-colors hover:bg-danger-soft hover:text-danger focus-visible:opacity-100 group-focus-within/commit:opacity-100 group-hover/commit:opacity-100"
              aria-label="Delete this commit reference"
              data-testid="commit-reference-delete"
              @click.stop="beginDelete(reference)"
            >
              <CloseGlyph small />
            </button>
          </span>
        </div>
      </li>
    </ul>
  </section>

  <Teleport to="body">
    <Transition name="dialog">
      <AppConfirm
        v-if="deletingReference"
        title="Delete this commit reference?"
        body="Removes the link between this commit and the task/step it was logged against. The commit itself in git is untouched."
        :blast="`${deletingReference.commitHash.slice(0, 7)} · ${deletingReference.comment} · not recoverable`"
        confirm-label="Delete reference"
        @cancel="deletingReference = null"
        @confirm="confirmDelete"
      />
    </Transition>
  </Teleport>
</template>
