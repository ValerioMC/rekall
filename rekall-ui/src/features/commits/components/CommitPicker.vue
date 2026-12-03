<script setup lang="ts">
import AppButton from '@/components/ui/AppButton.vue'
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { fetchRecentCommits } from '@/features/commits/api/commitReference.api'
import { repositoryNameOf } from '@/features/commits/lib/repository-name'
import { useSelectedProjectComponents } from '@/features/project/composables/useSelectedProjectComponents'
import { useConsoleStore } from '@/stores/console.store'
import { relativeTime } from '@/common/format/relative-time'
import type { RecentCommit } from '@/features/commits/model/commitReference'
import type { TaskId } from '@/model/branded'

/**
 * The recent log of the task's project folder, or of one component's repository when the project
 * has components, anchored under the button that opened it, so a commit can be logged by hand: pick
 * a row, or paste a hash the log does not reach. It only chooses; the button that hosts it does the
 * logging and closes it.
 */
const props = defineProps<{
  taskId: TaskId
  /** The element the panel hangs from: its right edge is the panel's right edge. */
  anchor: HTMLElement
  /** Hashes already logged against this task/step, marked so they are not picked twice. */
  loggedHashes: readonly string[]
  /** Whichever the host is doing right now, so the rows read as busy rather than dead. */
  busy: boolean
}>()

const emit = defineEmits<{ pick: [hash: string, componentId: string | null]; close: [] }>()

const HASH = /^[0-9a-fA-F]{4,40}$/

interface RepositoryChoice {
  readonly componentId: string | null
  readonly name: string
  readonly caption: 'project folder' | 'component'
}

const { selectedTask } = storeToRefs(useConsoleStore())
const projectComponents = useSelectedProjectComponents()
const componentId = ref<string | null>(null)
const choices = computed<readonly RepositoryChoice[]>(() => {
  const components = projectComponents.value ?? []
  if (components.length === 0) return []
  const ownName = repositoryNameOf(selectedTask.value?.projectRepoFolder ?? null)
  return [
    { componentId: null, name: ownName, caption: 'project folder' },
    ...components.map((component) => ({ componentId: component.id as string, name: component.name, caption: 'component' as const }))
  ]
})
const commits = ref<RecentCommit[]>([])
const loading = ref(true)
const failure = ref<string | null>(null)
const pasted = ref('')
const panel = ref<HTMLElement | null>(null)
const pasteField = ref<HTMLInputElement | null>(null)
const position = ref<{ top: number; left: number; width: number }>({ top: 0, left: 0, width: 0 })

const WIDTH = 400
const GUTTER = 8

const pastedHash = computed(() => pasted.value.trim())
const pastedIsHash = computed(() => HASH.test(pastedHash.value))

function isLogged(hash: string): boolean {
  return props.loggedHashes.includes(hash)
}

function place(): void {
  const rect = props.anchor.getBoundingClientRect()
  const width = Math.min(WIDTH, window.innerWidth - 2 * GUTTER)
  const left = Math.max(GUTTER, Math.min(rect.right - width, window.innerWidth - width - GUTTER))
  position.value = { top: rect.bottom + 6, left, width }
}

async function load(): Promise<void> {
  loading.value = true
  failure.value = null
  try {
    commits.value = await fetchRecentCommits(props.taskId, componentId.value)
  } catch (caught) {
    failure.value = caught instanceof Error ? caught.message : 'Could not read the recent commits.'
  } finally {
    loading.value = false
  }
}

function pick(hash: string): void {
  if (props.busy) return
  emit('pick', hash, componentId.value)
}

function chooseRepository(choice: RepositoryChoice): void {
  if (choice.componentId === componentId.value) return
  componentId.value = choice.componentId
  commits.value = []
  void load()
}

function submitPasted(): void {
  if (!pastedIsHash.value) return
  pick(pastedHash.value)
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') {
    event.stopPropagation()
    emit('close')
  }
}

function onPointerDown(event: PointerEvent): void {
  const target = event.target as Node | null
  if (!target) return
  if (panel.value?.contains(target) || props.anchor.contains(target)) return
  emit('close')
}

onMounted(async () => {
  place()
  window.addEventListener('keydown', onKeydown, true)
  window.addEventListener('pointerdown', onPointerDown, true)
  window.addEventListener('resize', place)
  window.addEventListener('scroll', place, true)
  void load()
  await nextTick()
  pasteField.value?.focus()
})

onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown, true)
  window.removeEventListener('pointerdown', onPointerDown, true)
  window.removeEventListener('resize', place)
  window.removeEventListener('scroll', place, true)
})
</script>

<template>
  <div
    ref="panel"
    class="commit-picker fixed z-(--z-overlay) origin-top-left flex max-h-[min(440px,calc(100vh-24px))] flex-col overflow-hidden rounded-card border border-border-strong bg-surface shadow-lift"
    :style="{ top: `${position.top}px`, left: `${position.left}px`, width: `${position.width}px` }"
    role="dialog"
    aria-label="Pick a commit to log"
    data-testid="commit-picker"
  >
    <div class="flex items-center gap-2 border-b border-border px-3.5 py-2.5">
      <span class="h-2.5 w-[3px] shrink-0 rounded-full bg-accent" aria-hidden="true" />
      <span class="eyebrow">Recent commits</span>
      <span
        v-if="!loading && !failure"
        class="ml-auto font-mono text-micro tabular-nums text-text-subtle"
        data-testid="commit-picker-count"
      >
        {{ commits.length }}
      </span>
    </div>

    <div
      v-if="choices.length > 0"
      class="grid grid-cols-2 gap-1.5 border-b border-border px-3 py-2 [&>:last-child:nth-child(odd)]:col-span-2"
      role="group"
      aria-label="Repository"
      data-testid="commit-picker-repositories"
    >
      <button
        v-for="choice in choices"
        :key="choice.componentId ?? 'project'"
        type="button"
        class="focus-ring grid h-10 min-w-0 cursor-pointer grid-cols-[14px_minmax(0,1fr)] items-center gap-x-2 rounded-control border px-2.5 text-left transition-colors duration-(--motion-quick)"
        :class="
          choice.componentId === componentId
            ? 'border-border-strong bg-surface-raised text-text shadow-[inset_0_-2px_0_var(--color-accent)]'
            : 'border-border text-text-muted hover:bg-surface-raised hover:text-text'
        "
        :aria-pressed="choice.componentId === componentId"
        data-testid="commit-picker-repository"
        @click="chooseRepository(choice)"
      >
        <svg
          class="row-span-2 size-3.5"
          :class="choice.componentId === componentId ? 'text-accent' : 'text-text-subtle'"
          viewBox="0 0 14 14"
          fill="none"
          aria-hidden="true"
        >
          <path
            v-if="choice.componentId === null"
            d="M2.5 6.4 7 2.6l4.5 3.8v5H8.4V8.6H5.6v2.8H2.5Z"
            stroke="currentColor"
            stroke-width="1.3"
            stroke-linejoin="round"
          />
          <path
            v-else
            d="M7 2 11.5 4.5v5L7 12 2.5 9.5v-5L7 2Zm0 2.5v7M2.5 4.5 7 7l4.5-2.5"
            stroke="currentColor"
            stroke-width="1.2"
            stroke-linejoin="round"
          />
        </svg>
        <span class="self-end truncate text-small font-medium leading-4" data-testid="commit-picker-repository-name">
          {{ choice.name }}
        </span>
        <span class="self-start truncate text-micro leading-[14px] text-text-subtle" data-testid="commit-picker-repository-caption">
          {{ choice.caption }}
        </span>
      </button>
    </div>

    <div class="min-h-0 flex-1 overflow-y-auto py-1" data-testid="commit-picker-log">
      <p
        v-if="loading"
        class="px-3.5 py-3 text-caption text-text-subtle"
        data-testid="commit-picker-loading"
      >
        Reading the log…
      </p>
      <p
        v-else-if="failure"
        class="px-3.5 py-3 text-caption leading-relaxed text-danger"
        data-testid="commit-picker-failure"
      >
        {{ failure }}
      </p>
      <ol v-else class="relative" :class="busy && 'pointer-events-none opacity-60'">
        <li v-for="(commit, index) in commits" :key="commit.hash" class="relative">
          <button
            type="button"
            class="commit-row focus-ring group/row relative flex w-full items-start gap-2.5 px-3.5 py-1.5 text-left transition-colors hover:bg-surface-raised disabled:cursor-default disabled:hover:bg-transparent"
            :disabled="isLogged(commit.hash)"
            :data-hash="commit.hash"
            data-testid="commit-picker-row"
            @click="pick(commit.hash)"
          >
            <span
              v-if="index > 0"
              class="pointer-events-none absolute left-[19.25px] top-0 h-[11px] w-[1.5px] bg-border-strong"
              aria-hidden="true"
              data-testid="commit-picker-rail-above"
            />
            <span
              v-if="index < commits.length - 1"
              class="pointer-events-none absolute bottom-0 left-[19.25px] top-[19px] w-[1.5px] bg-border-strong"
              aria-hidden="true"
              data-testid="commit-picker-rail-below"
            />
            <span class="relative mt-[5px] flex w-3 shrink-0 flex-col items-center" aria-hidden="true">
              <span
                class="size-2 rounded-full border-[1.5px]"
                :class="
                  isLogged(commit.hash)
                    ? 'border-accent bg-accent'
                    : index === 0
                      ? 'border-anchor bg-anchor/30'
                      : 'border-border-strong bg-surface group-hover/row:border-accent'
                "
              />
            </span>

            <span class="flex min-w-0 flex-1 flex-col gap-0.5">
              <span class="flex min-w-0 items-center gap-2">
                <span
                  class="shrink-0 rounded-control border border-border-strong bg-surface-raised px-1.5 py-px font-mono text-micro text-accent"
                  data-testid="commit-picker-hash"
                >
                  {{ commit.hash.slice(0, 7) }}
                </span>
                <span
                  v-if="index === 0"
                  class="shrink-0 rounded-key border border-anchor-line bg-anchor-soft px-1.5 py-px font-mono text-micro uppercase tracking-[0.06em] text-anchor"
                >
                  tip
                </span>
                <span
                  v-if="isLogged(commit.hash)"
                  class="shrink-0 rounded-key bg-accent-soft px-1.5 py-px text-micro font-semibold uppercase tracking-[0.06em] text-accent"
                  data-testid="commit-picker-logged"
                >
                  logged
                </span>
                <span class="ml-auto shrink-0 text-micro text-text-subtle">
                  {{ relativeTime(commit.committedAt) }}
                </span>
              </span>
              <span
                class="truncate text-small leading-snug"
                :class="isLogged(commit.hash) ? 'text-text-subtle' : 'text-text'"
                :title="commit.subject"
                data-testid="commit-picker-subject"
              >
                {{ commit.subject }}
              </span>
            </span>
          </button>
        </li>
      </ol>
    </div>

    <form
      class="flex items-center gap-2 border-t border-border bg-canvas px-3 py-2.5"
      @submit.prevent="submitPasted"
    >
      <label class="sr-only" for="commit-picker-hash">A commit hash the log does not reach</label>
      <input
        id="commit-picker-hash"
        ref="pasteField"
        v-model="pasted"
        type="text"
        autocomplete="off"
        spellcheck="false"
        placeholder="or paste a hash…"
        class="focus-ring h-7 min-w-0 flex-1 rounded-control border border-border bg-surface px-2.5 font-mono text-caption text-text placeholder:font-sans placeholder:text-text-subtle"
        :class="pasted && !pastedIsHash && 'border-danger'"
        :disabled="busy"
        data-testid="commit-picker-paste"
      />
      <AppButton
        variant="primary"
        size="sm"
        type="submit"
        :disabled="busy || !pastedIsHash"
        data-testid="commit-picker-log-pasted"
      >
        Log
      </AppButton>
    </form>
  </div>
</template>

<style scoped>
.commit-picker {
  transform-origin: top right;
}
</style>
