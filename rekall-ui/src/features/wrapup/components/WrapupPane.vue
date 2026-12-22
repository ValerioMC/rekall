<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import AppButton from '@/components/ui/AppButton.vue'
import AppEmptyState from '@/components/ui/AppEmptyState.vue'
import AppConfirm from '@/components/ui/AppConfirm.vue'
import { AsyncMarkdownEditor as AppMarkdownEditor } from '@/components/ui/AsyncMarkdownEditor'
import AppModeToggle from '@/components/ui/AppModeToggle.vue'
import WrapupHereDialog from '@/features/wrapup/components/WrapupHereDialog.vue'
import WrapupFreshnessTag from '@/features/wrapup/components/WrapupFreshnessTag.vue'
import WrapupVersionsPanel from '@/features/wrapup/components/WrapupVersionsPanel.vue'
import { useWrapupPageReferences } from '@/features/wrapup/composables/useWrapupPageReferences'
import { useWrapupVisit } from '@/features/wrapup/composables/useWrapupVisit'
import TaskTitleRow from '@/features/catalog/components/TaskTitleRow.vue'
import { useConsoleStore } from '@/stores/console.store'
import { useToastStore } from '@/stores/toast.store'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { useOpenSession } from '@/features/claude/composables/useOpenSession'
import { useEditorMode } from '@/composables/useEditorMode'
import { relativeTime } from '@/common/format/relative-time'
import { rkWrapupCommand } from '@/common/format/rk-command'
import { preferredProvider } from '@/common/config/session-launch'
import { SESSION_PROVIDER_LABEL } from '@/features/claude/model/session-provider'
import { WRAPUP_AUTHOR_LABEL } from '@/features/wrapup/model/wrapup'
import { isEpic } from '@/features/catalog/model/catalog'
import type { Terminal } from '@/features/claude/model/terminal'

/** On the task page the title is already above the tabs, so the pane keeps only its actions. */
defineProps<{ embedded?: boolean }>()

const store = useConsoleStore()
const terminals = useTerminalStore()
const openSession = useOpenSession()
const { selectedTask, selectedWrapup, wrapupIsBehind } = storeToRefs(store)
const { run } = useAsyncAction()
const { run: runSend, isRunning: sendingWrapupHere } = useAsyncAction()

const scroller = ref<HTMLElement | null>(null)
const { pages, addressOf } = useWrapupPageReferences(() => selectedTask.value?.projectId)
const { visit, settleReturn } = useWrapupVisit(scroller, () => selectedTask.value?.id)

function openPage(title: string, link: HTMLElement): void {
  const address = addressOf(title)
  if (address) visit(address, title, link)
}

const liveTerminal = computed(() => terminals.terminalForTask(selectedTask.value?.id ?? null))
const wrapupHereOpen = ref(false)

function matchingWrapupSession(): Terminal | null {
  const session = liveTerminal.value
  if (!session) return null
  const provider = preferredProvider()
  if (session.provider === provider) return session
  useToastStore().notifyError(new Error(
    `${SESSION_PROVIDER_LABEL[session.provider]} is open on this task. To write a wrapup with ${SESSION_PROVIDER_LABEL[provider]}, first open a session with that provider.`
  ))
  return null
}

function openWrapupHere(): void {
  if (matchingWrapupSession()) wrapupHereOpen.value = true
}

const { mode, openFor } = useEditorMode('read')
const isConfirmingDelete = ref(false)
const showingVersions = ref(false)

const isDrafting = ref(false)
const draft = ref('')
let saveTimer: ReturnType<typeof setTimeout> | null = null

watch(
  () => selectedTask.value?.id ?? null,
  () => {
    if (saveTimer) clearTimeout(saveTimer)
    draft.value = selectedWrapup.value?.bodyMarkdown ?? ''
    isDrafting.value = false
    showingVersions.value = false
    openFor(selectedWrapup.value?.bodyMarkdown ?? '')
  },
  { immediate: true }
)

// In read mode, adopt a body that lands over the SSE feed; in write mode the buffer belongs to
// the person typing, so leave it alone.
watch(
  () => selectedWrapup.value?.bodyMarkdown ?? '',
  (value) => {
    if (mode.value === 'write' || value === draft.value) return
    draft.value = value
  }
)

const writtenBy = computed(() =>
  selectedWrapup.value ? WRAPUP_AUTHOR_LABEL[selectedWrapup.value.writtenBy] : ''
)

function scheduleSave(): void {
  const task = selectedTask.value
  if (!task) return
  if (!draft.value.trim()) {
    store.saveState = 'saved'
    return
  }
  store.saveState = 'unsaved'
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    void run(() => store.saveWrapupBody(task.id, draft.value))
  }, 700)
}

function adoptRestoredWrapup(): void {
  draft.value = selectedWrapup.value?.bodyMarkdown ?? ''
  showingVersions.value = false
}

function beginWriting(): void {
  isDrafting.value = true
  mode.value = 'write'
}

async function confirmDelete(): Promise<void> {
  const task = selectedTask.value
  if (!task) return
  await run(() => store.removeWrapup(task.id), 'Wrapup deleted')
  isConfirmingDelete.value = false
}

async function sendWrapupHere(message: string): Promise<void> {
  const task = selectedTask.value
  const terminal = matchingWrapupSession()
  if (!task || !terminal) return
  const sent = await runSend(
    () => terminals.sendCommand(terminal.id, rkWrapupCommand(task.anchor, message)),
    'Sent to the session.'
  )
  if (sent === null) return
  wrapupHereOpen.value = false
  openSession(terminal)
}
</script>

<template>
  <section class="flex min-h-0 min-w-0 flex-1 flex-col bg-canvas" aria-label="Wrapup">
    <p v-if="!selectedTask" class="px-9 py-12 text-body text-text-muted">
      Pick a task to see what it currently is.
    </p>

    <template v-else>
      <header class="flex shrink-0 items-start gap-3.5 border-b border-border px-5 py-3.5">
        <div v-if="!embedded" class="min-w-0 flex-1">
          <p class="eyebrow flex items-center gap-1.5">
            <span class="h-2.5 w-[3px] shrink-0 rounded-full bg-accent" aria-hidden="true" />
            Wrapup
          </p>
          <TaskTitleRow :task="selectedTask" copy-testid="copy-wrapup-anchor" />
        </div>
        <span v-else class="flex-1" />

        <AppButton
          v-if="liveTerminal"
          variant="quiet"
          size="sm"
          data-testid="wrapup-here"
          title="Type the wrapup command into the session already running here"
          @click="openWrapupHere"
        >
          <span
            class="session-caret shrink-0"
            :class="sendingWrapupHere && 'session-caret-busy'"
            aria-hidden="true"
          />
          Wrapup here
        </AppButton>

        <AppButton
          v-if="!isEpic(selectedTask)"
          variant="quiet"
          size="sm"
          :pressed="showingVersions"
          data-testid="wrapup-versions-toggle"
          title="The earlier texts of this wrapup"
          @click="showingVersions = !showingVersions"
        >
          Versions
        </AppButton>

        <div v-if="selectedWrapup" class="flex shrink-0 items-center gap-2">
          <AppModeToggle v-model="mode" />
          <AppButton variant="danger-quiet" size="sm" @click="isConfirmingDelete = true">Delete</AppButton>
        </div>
      </header>

      <div
        v-if="selectedWrapup"
        class="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-border bg-surface px-5 py-2.5"
      >
        <span class="inline-flex items-center gap-1.5 text-caption text-text-muted">
          <svg
            v-if="selectedWrapup.writtenBy === 'CLAUDE'"
            class="size-3 shrink-0 text-text-subtle"
            viewBox="0 0 12 12"
            aria-hidden="true"
          >
            <path
              d="M6 0.5v3M6 8.5v3M0.5 6h3M8.5 6h3M2.3 2.3l2.1 2.1M7.6 7.6l2.1 2.1M9.7 2.3 7.6 4.4M4.4 7.6l-2.1 2.1"
              stroke="currentColor"
              stroke-width="1"
              stroke-linecap="round"
            />
          </svg>
          <svg v-else class="size-3 shrink-0 text-text-subtle" viewBox="0 0 12 12" aria-hidden="true">
            <path
              d="M2 10 3 6.6l4.4-4.4a1.2 1.2 0 0 1 1.7 1.7L4.7 8.3 2 10Z"
              fill="none"
              stroke="currentColor"
              stroke-width="1"
              stroke-linejoin="round"
            />
          </svg>
          Written by
          <span class="font-medium text-text">{{ writtenBy }}</span>
          <span class="text-text-muted">
            &middot; {{ relativeTime(selectedWrapup.updatedAt) }}
          </span>
        </span>

        <WrapupFreshnessTag :task-id="selectedWrapup.taskId" :wrapup-updated-at="selectedWrapup.updatedAt" />

        <span
          v-if="wrapupIsBehind > 0"
          class="inline-flex items-center gap-1.5 rounded-key bg-warn-soft px-2 py-0.5 text-caption text-warn"
        >
          <span class="size-[5px] shrink-0 rounded-full bg-warn" aria-hidden="true" />
          {{ wrapupIsBehind }} note{{ wrapupIsBehind === 1 ? ' is' : 's are' }} newer than this
        </span>
      </div>

      <WrapupVersionsPanel
        v-if="showingVersions"
        :task-id="selectedTask.id"
        :wrapup-updated-at="selectedWrapup?.updatedAt ?? null"
        @restored="adoptRestoredWrapup"
      />

      <div v-else-if="!selectedWrapup && !isDrafting" class="grid min-h-0 flex-1 place-items-center p-10 page-scroll" data-testid="wrapup-empty">
        <AppEmptyState
          title="No wrapup yet"
          description="One per task, replaced each time it is written. It says what the implementation is now and never what changed along the way; that is what the notes are for."
        >
          <AppButton size="sm" data-testid="write-wrapup-by-hand" @click="beginWriting">Write it yourself</AppButton>
          <p class="mt-3 text-small text-text-muted">
            Or at the end of a session, in its terminal:
            <span class="font-mono text-anchor">{{ rkWrapupCommand(selectedTask.anchor) }}</span>
          </p>
        </AppEmptyState>
      </div>

      <div v-else class="flex min-h-0 flex-1 flex-col">
        <p
          v-if="isDrafting && !selectedWrapup"
          class="shrink-0 border-b border-border bg-surface px-5 py-2 text-caption text-text-muted"
        >
          This saves itself. Describe the state, not the session.
        </p>
        <div ref="scroller" class="min-h-0 flex-1 page-scroll p-4">
          <Transition name="fade-quick" mode="out-in">
            <AppMarkdownEditor
              v-if="mode === 'write'"
              key="write"
              v-model="draft"
              height="100%"
              :path-root="selectedTask?.projectRepoFolder"
              :picture-owner="selectedTask && { kind: 'TASK', id: selectedTask.id }"
              :pages="pages"
              @update:model-value="scheduleSave"
            />
            <AppMarkdownEditor
              v-else
              key="read"
              :model-value="draft"
              :pages="pages"
              readonly
              :read-settings="!embedded"
              @open-page="openPage"
              @painted="settleReturn"
            />
          </Transition>
        </div>
      </div>
    </template>

    <Transition name="dialog">
      <AppConfirm
        v-if="isConfirmingDelete && selectedTask"
        :title="`Delete the wrapup on ${selectedTask.title}?`"
        body="The task and its notes stay. What goes is the description of where the implementation currently stands."
        blast="its earlier texts stay in Versions · the next `/rk … wrapup` starts from nothing"
        confirm-label="Delete wrapup"
        @cancel="isConfirmingDelete = false"
        @confirm="confirmDelete"
      />
    </Transition>

    <Transition name="dialog">
      <WrapupHereDialog
        v-if="wrapupHereOpen && selectedTask"
        :task-title="selectedTask.title"
        :anchor="selectedTask.anchor"
        :sending="sendingWrapupHere"
        @cancel="wrapupHereOpen = false"
        @send="sendWrapupHere"
      />
    </Transition>
  </section>
</template>
