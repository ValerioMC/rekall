<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useConsoleStore } from '@/stores/console.store'
import { useChatPaneShown } from '@/features/chat/composables/useChatPaneShown'
import { useChatStore } from '@/features/chat/store/chat.store'
import { useTerminalPaneShown } from '@/features/claude/composables/useTerminalPaneShown'
import { useClaudeCommandUpdateStore } from '@/features/claude/store/claudeCommandUpdate.store'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import CommandUpdateMark from '@/features/claude/components/CommandUpdateMark.vue'
import type { Terminal } from '@/features/claude/model/terminal'
import { useModalGate } from '@/composables/useModalGate'
import DockStatus from '@/features/thread/components/DockStatus.vue'
import DockStatusMore from '@/features/thread/components/DockStatusMore.vue'
import ThreadPeek from '@/features/thread/components/ThreadPeek.vue'
import { useOpenFullThread } from '@/features/thread/composables/useOpenFullThread'
import { DOCK_FIXED_SEGMENT, DOCK_TRACK_MORE, DOCK_TRACK_SEGMENT, useDockFit } from '@/features/thread/composables/useDockFit'
import type { TaskStatus } from '@/features/thread/lib/status-of-task'
import { useStatuses } from '@/features/thread/composables/useStatuses'
import { isTalkSession } from '@/features/talk/lib/talk-subject'
import { useTalkStore } from '@/features/talk/store/talk.store'
import RunningTasksPanel from './RunningTasksPanel.vue'
import TerminalFloat from './TerminalFloat.vue'
import TerminalSessionsPanel from './TerminalSessionsPanel.vue'

/**
 * The shell reserves space for the controls while their panels open above them over the page.
 */
type DockPanel = 'running' | 'sessions' | 'peek'

const store = useConsoleStore()
const terminals = useTerminalStore()
const { runningEntries } = storeToRefs(store)
const { terminals: allTerminals, floatingId } = storeToRefs(terminals)
const { updating: updatingCommands } = storeToRefs(useClaudeCommandUpdateStore())
const { isModalOpen } = useModalGate()
const chat = useChatStore()
const talk = useTalkStore()
const openFullThread = useOpenFullThread()
const root = ref<HTMLElement | null>(null)
type SessionPiece = { focusWhatWaits: () => void; focusCapsule: () => void }

const sessionPieces = new Map<string, SessionPiece>()

const open = ref<DockPanel | null>(null)
const peekedKey = ref<string | null>(null)
const instant = ref(false)
const floating = computed(() => allTerminals.value.find((terminal) => terminal.id === floatingId.value) ?? null)

const terminalShown = useTerminalPaneShown()
const chatShown = useChatPaneShown()
const onSessionPane = computed(() => terminalShown.value || chatShown.value)

const shownKey = computed<string | null>(() => (onSessionPane.value ? (store.selectedTaskId ?? store.projectChatId) : null))
const { statuses: liveWork, now } = useStatuses(shownKey)
/** The talk's own panel, or its folded bar, already shows that session. */
const statuses = computed(() => liveWork.value.filter(({ session }) => !talk.subject || !isTalkSession(session, talk.subject)))
const sharesRow = computed(() => talk.subject !== null && talk.folded)
const primary = computed(() => statuses.value[0] ?? null)
const peeked = computed(() => statuses.value.find((status) => status.key === peekedKey.value) ?? null)

const showsRunning = computed(() => runningEntries.value.length > 0)
const fixedSegments = computed(() => Number(updatingCommands.value) + Number(showsRunning.value))
const { row, bar, track, shown: shownStatuses, others } = useDockFit(statuses, fixedSegments)
const showsSessions = computed(() => primary.value !== null)
const showsBar = computed(() => updatingCommands.value || showsRunning.value)
const visible = computed(() => showsBar.value || showsSessions.value || floating.value !== null)

function toggle(panel: DockPanel, fromKeyboard = false): void {
  terminals.unfloat()
  instant.value = fromKeyboard
  open.value = open.value === panel ? null : panel
}

function pressSession(status: TaskStatus, fromKeyboard: boolean): void {
  if (!status.taskId) {
    toggle('sessions', fromKeyboard)
    return
  }
  const swapsPeek = open.value === 'peek' && peekedKey.value !== status.key
  peekedKey.value = status.key
  if (swapsPeek) instant.value = fromKeyboard
  else toggle('peek', fromKeyboard)
}

function isOpenSegment(status: TaskStatus): boolean {
  return open.value === 'sessions' || (open.value === 'peek' && peekedKey.value === status.key)
}

function holdPiece(key: string, piece: unknown): void {
  if (piece) sessionPieces.set(key, piece as SessionPiece)
  else sessionPieces.delete(key)
}

function openFullThreadOfPeeked(): void {
  const taskId = peeked.value?.taskId
  if (!taskId) return
  openFullThread(taskId, chat.chatForTask(taskId))
  close()
}

async function closeAndReturnFocus(): Promise<void> {
  const keyToFocus = open.value === 'peek' ? peekedKey.value : primary.value?.key
  close()
  await nextTick()
  const piece = (keyToFocus ? sessionPieces.get(keyToFocus) : undefined) ?? (primary.value ? sessionPieces.get(primary.value.key) : undefined)
  piece?.focusCapsule()
}

function float(terminal: Terminal): void {
  terminals.float(terminal.id)
}

function close(): void {
  open.value = null
}

watch([onSessionPane, floatingId], ([onPane, floatedId]) => {
  if (onPane && floatedId) terminals.unfloat()
})

watch(floatingId, (floatedId) => {
  if (floatedId && open.value === 'peek') close()
})

watch(peeked, (status) => {
  if (!status && open.value === 'peek') close()
})

watch([showsRunning, showsSessions], ([running, sessions]) => {
  if (open.value === 'running' && !running) close()
  if ((open.value === 'sessions' || open.value === 'peek') && !sessions) close()
})

function onPointerDown(event: PointerEvent): void {
  if (!open.value || !root.value) return
  if (!root.value.contains(event.target as Node)) close()
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape' && open.value) {
    instant.value = true
    void closeAndReturnFocus()
  }
  if (event.key === '.' && event.metaKey && isModalOpen.value === 0 && primary.value) {
    event.preventDefault()
    sessionPieces.get(primary.value.key)?.focusWhatWaits()
  }
}

onMounted(() => {
  document.addEventListener('pointerdown', onPointerDown)
  document.addEventListener('keydown', onKeydown)
})

onUnmounted(() => {
  document.removeEventListener('pointerdown', onPointerDown)
  document.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <div
    v-if="visible"
    ref="root"
    class="pointer-events-none @container relative z-(--z-sticky) min-w-0 shrink-0"
    data-testid="shell-dock"
  >
    <div class="absolute inset-x-4 bottom-full mb-2 flex flex-col items-start gap-2 *:pointer-events-auto">
      <Transition
        :name="open === 'peek' ? 'peek' : 'popover'"
        :css="!instant"
        mode="out-in"
        @before-leave="(element) => element.setAttribute('inert', '')"
      >
        <RunningTasksPanel v-if="open === 'running'" class="w-[420px] max-w-[calc(100dvw-2rem)] origin-bottom-left" @close="close" />
        <TerminalSessionsPanel v-else-if="open === 'sessions'" class="w-[420px] max-w-[calc(100dvw-2rem)] origin-bottom-left" @close="close" @float="float" />
        <ThreadPeek
          v-else-if="open === 'peek' && peeked"
          :key="peeked.key"
          :status="peeked"
          :now="now"
          class="w-[420px] max-w-[calc(100dvw-2rem)] origin-bottom-left"
          @close="closeAndReturnFocus"
          @open-thread="openFullThreadOfPeeked"
          @open-sessions="toggle('sessions')"
        />
      </Transition>

      <Transition name="fade-quick" @before-leave="(element) => element.setAttribute('inert', '')">
        <TerminalFloat v-if="floating" :terminal="floating" />
      </Transition>
    </div>
    <div v-if="showsBar || showsSessions" ref="row" class="pointer-events-auto relative flex flex-wrap items-center gap-2 border-t border-border bg-surface py-1.5 pl-4" :class="sharesRow ? 'pr-72' : 'pr-4'" data-testid="shell-dock-controls">
      <div
        ref="bar"
        class="dock-bar flex h-row max-w-full items-stretch overflow-hidden rounded-full border border-border-strong bg-surface shadow-lift"
        role="toolbar"
        aria-label="Live work"
        data-testid="shell-dock-bar"
      >
        <span
          v-if="updatingCommands"
          v-bind="{ [DOCK_FIXED_SEGMENT]: '' }"
          class="relative flex items-center pl-3 pr-3.5 text-small font-medium text-text"
          role="status"
          data-testid="command-update-dock"
        >
          <CommandUpdateMark />
        </span>

        <button
          v-if="showsRunning"
          v-bind="{ [DOCK_FIXED_SEGMENT]: '' }"
          class="dock-segment dock-segment-time"
          :aria-expanded="open === 'running'"
          aria-controls="dock-panel-running"
          data-testid="running-dock-toggle"
          @click="toggle('running', $event.detail === 0)"
        >
          <span class="time-dial shrink-0" aria-hidden="true" />
          <span class="whitespace-nowrap">{{ runningEntries.length }} in progress</span>
        </button>

        <TransitionGroup move-class="dock-session-move">
          <DockStatus
            v-for="(shown, index) in shownStatuses"
            :key="shown.key"
            :ref="(piece) => holdPiece(shown.key, piece)"
            :status="shown"
            :first="index === 0"
            :open="isOpenSegment(shown)"
            :controls="shown.taskId ? 'dock-panel-peek' : 'dock-panel-sessions'"
            @press="pressSession(shown, $event)"
          />
        </TransitionGroup>

        <DockStatusMore v-if="others > 0" :others="others" :open="open === 'sessions'" controls="dock-panel-sessions" @press="toggle('sessions', $event)" />
      </div>
      <div class="pointer-events-none invisible absolute inset-x-0 top-0 h-0 overflow-hidden" inert aria-hidden="true">
        <div ref="track" class="flex w-max">
          <DockStatus
            v-for="(each, index) in statuses"
            :key="each.key"
            v-bind="{ [DOCK_TRACK_SEGMENT]: '' }"
            :status="each"
            :first="index === 0"
            :open="false"
            controls="dock-panel-sessions"
            measuring
          />
          <DockStatusMore v-if="statuses.length > 1" v-bind="{ [DOCK_TRACK_MORE]: '' }" :others="statuses.length" :open="false" controls="dock-panel-sessions" measuring />
        </div>
      </div>
    </div>
  </div>
</template>
