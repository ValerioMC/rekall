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
import { useStatuses } from '@/features/thread/composables/useStatuses'
import RunningTasksPanel from './RunningTasksPanel.vue'
import TerminalFloat from './TerminalFloat.vue'
import TerminalSessionsPanel from './TerminalSessionsPanel.vue'

/**
 * Live work in the bottom left corner of every screen. The time segment and the /rk command update
 * sit in a capsule; beside it the status of the work that needs you most opens the peek of its
 * thread over the page, with a quieter chip for the next one that opens the list of every session.
 * A sheet belongs to whichever was pressed last; pressing it again, Escape, or a click anywhere
 * else closes it, and Escape or the close key hands focus back to the capsule. A keyboard action
 * opens and closes at once. Whatever has nothing to show leaves, and the corner with it. The status
 * of the task whose full thread is on screen steps aside. A terminal session picked from the list
 * opens in a floating panel above the bar instead of the full terminal pane; it stays until
 * minimized, the session is gone or a session takes the screen.
 */
type DockPanel = 'running' | 'sessions' | 'peek'

const store = useConsoleStore()
const terminals = useTerminalStore()
const { runningEntries } = storeToRefs(store)
const { terminals: allTerminals, floatingId } = storeToRefs(terminals)
const { updating: updatingCommands } = storeToRefs(useClaudeCommandUpdateStore())
const { isModalOpen } = useModalGate()
const chat = useChatStore()
const openFullThread = useOpenFullThread()
const root = ref<HTMLElement | null>(null)
const primaryStatus = ref<{ focusWhatWaits: () => void; focusCapsule: () => void } | null>(null)

const open = ref<DockPanel | null>(null)
const instant = ref(false)
const floating = computed(() => allTerminals.value.find((terminal) => terminal.id === floatingId.value) ?? null)

const terminalShown = useTerminalPaneShown()
const chatShown = useChatPaneShown()
const onSessionPane = computed(() => terminalShown.value || chatShown.value)

const shownKey = computed<string | null>(() => (onSessionPane.value ? (store.selectedTaskId ?? store.projectChatId) : null))
const { statuses, now } = useStatuses(shownKey)
const primary = computed(() => statuses.value[0] ?? null)
const next = computed(() => statuses.value[1] ?? null)
const others = computed(() => Math.max(0, statuses.value.length - 2))

const showsRunning = computed(() => runningEntries.value.length > 0)
const showsSessions = computed(() => primary.value !== null)
const showsBar = computed(() => updatingCommands.value || showsRunning.value)
const visible = computed(() => showsBar.value || showsSessions.value || floating.value !== null)

function toggle(panel: DockPanel, fromKeyboard = false): void {
  terminals.unfloat()
  instant.value = fromKeyboard
  open.value = open.value === panel ? null : panel
}

function pressStatus(fromKeyboard: boolean): void {
  toggle(primary.value?.taskId ? 'peek' : 'sessions', fromKeyboard)
}

function openFullThreadOfPrimary(): void {
  const taskId = primary.value?.taskId
  if (!taskId) return
  openFullThread(taskId, chat.chatForTask(taskId))
  close()
}

async function closeAndReturnFocus(): Promise<void> {
  close()
  await nextTick()
  primaryStatus.value?.focusCapsule()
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
  if (event.key === '.' && event.metaKey && isModalOpen.value === 0 && primaryStatus.value) {
    event.preventDefault()
    primaryStatus.value.focusWhatWaits()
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
    class="pointer-events-none @container fixed inset-x-0 bottom-2.5 z-(--z-sticky)"
    data-testid="shell-dock"
  >
    <div class="pointer-events-auto ml-4 flex w-fit max-w-[calc(100%-2rem)] flex-col items-start gap-2">
      <Transition
        :name="open === 'peek' ? 'peek' : 'popover'"
        :css="!instant"
        mode="out-in"
        @before-leave="(element) => element.setAttribute('inert', '')"
      >
        <RunningTasksPanel v-if="open === 'running'" class="w-[420px] max-w-[calc(100dvw-2rem)] origin-bottom-left" @close="close" />
        <TerminalSessionsPanel v-else-if="open === 'sessions'" class="w-[420px] max-w-[calc(100dvw-2rem)] origin-bottom-left" @close="close" @float="float" />
        <ThreadPeek
          v-else-if="open === 'peek' && primary"
          :key="primary.key"
          :status="primary"
          class="w-[420px] max-w-[calc(100dvw-2rem)] origin-bottom-left"
          @close="closeAndReturnFocus"
          @open-thread="openFullThreadOfPrimary"
          @open-sessions="toggle('sessions')"
        />
      </Transition>

      <Transition name="fade-quick" @before-leave="(element) => element.setAttribute('inert', '')">
        <TerminalFloat v-if="floating" :terminal="floating" />
      </Transition>

      <DockStatusMore
        v-if="next"
        :key="next.key"
        :status="next"
        :others="others"
        :open="open === 'sessions'"
        controls="dock-panel-sessions"
        @press="toggle('sessions', $event)"
      />

      <div class="flex max-w-full items-center gap-2">
        <div
          v-if="showsBar"
          class="dock-bar glass flex h-10 items-stretch overflow-hidden rounded-full border border-border-strong shadow-lift"
          role="toolbar"
          aria-label="Live work"
          data-testid="shell-dock-bar"
        >
          <span
            v-if="updatingCommands"
            class="flex items-center pl-3 pr-3.5 text-small font-medium text-text"
            role="status"
            data-testid="command-update-dock"
          >
            <CommandUpdateMark />
          </span>

          <span v-if="updatingCommands && showsRunning" class="dock-divider" aria-hidden="true" />

          <button
            v-if="showsRunning"
            class="dock-segment dock-segment-time"
            :aria-expanded="open === 'running'"
            aria-controls="dock-panel-running"
            data-testid="running-dock-toggle"
            @click="toggle('running')"
          >
            <span class="time-dial shrink-0" aria-hidden="true" />
            <span class="whitespace-nowrap">{{ runningEntries.length }} in progress</span>
          </button>
        </div>

        <DockStatus
          v-if="primary"
          :key="primary.key"
          ref="primaryStatus"
          :status="primary"
          :now="now"
          :open="open === 'peek' || open === 'sessions'"
          :controls="primary.taskId ? 'dock-panel-peek' : 'dock-panel-sessions'"
          @press="pressStatus"
        />
      </div>
    </div>
  </div>
</template>
