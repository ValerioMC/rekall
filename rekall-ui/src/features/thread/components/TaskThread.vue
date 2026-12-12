<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useStickToBottom } from '@/features/chat/composables/useStickToBottom'
import type { ChatStatus } from '@/features/chat/lib/chat-status'
import { SESSION_PROVIDER_LABEL } from '@/features/claude/model/session-provider'
import type { Terminal } from '@/features/claude/model/terminal'
import type { TaskStep } from '@/features/steps/model/task-step'
import type { TaskId } from '@/model/branded'
import { planPosition, planRailGroups } from '../lib/plan-rail'
import { sessionWindows } from '../lib/session-windows'
import { threadSegments, type ThreadSegment } from '../lib/thread-segments'
import type { MilestoneEntry, ThreadEntry } from '../model/thread-entry'
import ThreadComposer from './ThreadComposer.vue'
import ThreadDivider from './ThreadDivider.vue'
import ThreadEarlierSession from './ThreadEarlierSession.vue'
import ThreadEntryRow from './ThreadEntryRow.vue'
import ThreadFullChat from './ThreadFullChat.vue'
import ThreadPlanRail from './ThreadPlanRail.vue'
import ThreadTerminalStretch from './ThreadTerminalStretch.vue'

/**
 * A task's one conversation as the chat pane's body: Rekall's milestones as the reading line, the
 * words of the live chat between them, a divider where a session took over, and the plan beside it.
 * J and K walk the lines. Under 60rem the rail leaves and a strip keeps the plan's place and what waits.
 * The composer under it writes to the live chat; a stretch of actions opens to the session's whole chat in place of the log.
 */
const props = defineProps<{
  taskId: TaskId
  entries: readonly ThreadEntry[]
  steps: readonly TaskStep[]
  sessions: readonly Terminal[]
  /** The live chat session of the task, or null. */
  session: Terminal | null
  status: ChatStatus
  liveTerminal: Terminal | null
  onOpened: (session: Terminal) => void
}>()

const scroller = ref<HTMLElement | null>(null)
const laneInsets = ref({ left: 'var(--thread-padding)', right: 'var(--thread-padding)' })
const known = new Set(props.entries.map((entry) => entry.key))
const arriving = ref<ReadonlySet<string>>(new Set())

const live = computed(() => props.session?.live === true)
const segments = computed(() => threadSegments(props.entries, live.value))
const windows = computed(() => sessionWindows(props.steps, props.sessions))
const groups = computed(() => planRailGroups(props.steps, windows.value, live.value))
const position = computed(() => planPosition(props.steps, groups.value))
const waiting = computed(() => {
  if (props.status === 'waiting' && props.session) return `${SESSION_PROVIDER_LABEL[props.session.provider]} is waiting for you`
  return position.value.claimed > 0 ? `${position.value.claimed} to review` : null
})

const { stuck, unseen, onScroll, jumpToLatest } = useStickToBottom(scroller, () => props.entries)

const list = ref<HTMLElement | null>(null)
const fullChat = ref<InstanceType<typeof ThreadFullChat> | null>(null)
const fullChatOpen = ref(false)
let resizes: ResizeObserver | null = null
let returnFocusTo: HTMLElement | null = null
let scrollBeforeFullChat = 0

function scrollToLatest(): void {
  if (scroller.value) scroller.value.scrollTop = scroller.value.scrollHeight
}

function measureLaneInsets(): void {
  const log = scroller.value?.getBoundingClientRect()
  const lane = list.value?.getBoundingClientRect()
  if (!log?.width || !lane?.width) return
  laneInsets.value = { left: `${lane.left - log.left}px`, right: `${log.right - lane.right}px` }
}

onMounted(async () => {
  await nextTick()
  measureLaneInsets()
  scrollToLatest()
  if (typeof ResizeObserver === 'undefined' || !list.value || !scroller.value) return
  resizes = new ResizeObserver(() => {
    measureLaneInsets()
    if (stuck.value) scrollToLatest()
  })
  resizes.observe(list.value)
  resizes.observe(scroller.value)
})

onBeforeUnmount(() => resizes?.disconnect())

async function openFullChat(opener: HTMLElement): Promise<void> {
  returnFocusTo = opener
  scrollBeforeFullChat = scroller.value?.scrollTop ?? 0
  fullChatOpen.value = true
  await nextTick()
  fullChat.value?.focus()
}

async function leaveFullChat(): Promise<void> {
  fullChatOpen.value = false
  await nextTick()
  if (scroller.value) scroller.value.scrollTop = scrollBeforeFullChat
  returnFocusTo?.focus({ preventScroll: true })
}

watch(
  () => props.session,
  (session) => {
    if (session === null) fullChatOpen.value = false
  }
)

watch(
  () => props.entries,
  (current) => {
    const fresh = current.filter((entry) => !known.has(entry.key))
    fresh.forEach((entry) => known.add(entry.key))
    if (fresh.length > 0) arriving.value = new Set([...arriving.value, ...fresh.map((entry) => entry.key)])
  }
)

const lastKey = computed(() => {
  const lastSegment = segments.value[segments.value.length - 1]
  return lastSegment && !lastSegment.wordsGone ? (lastSegment.entries[lastSegment.entries.length - 1]?.key ?? null) : null
})

function providerOf(segment: ThreadSegment): Terminal['provider'] | null {
  return segment.divider?.provider ?? windows.value.find((window) => window.ordinal === 1)?.provider ?? null
}

function milestonesOf(entry: ThreadEntry): readonly MilestoneEntry[] {
  return entry.type === 'terminalStretch' ? entry.milestones : []
}

function walk(event: KeyboardEvent): void {
  if (event.metaKey || event.ctrlKey || event.altKey) return
  const key = event.key.toLowerCase()
  if (key !== 'j' && key !== 'k') return
  const rows = Array.from(scroller.value?.querySelectorAll<HTMLElement>('[data-thread-entry]') ?? [])
  if (rows.length === 0) return
  event.preventDefault()
  const current = rows.findIndex((row) => row === document.activeElement || row.contains(document.activeElement))
  const next = key === 'j' ? Math.min(rows.length - 1, current + 1) : Math.max(0, current === -1 ? rows.length - 1 : current - 1)
  const target = rows[next]
  target?.focus({ preventScroll: true })
  target?.scrollIntoView({ block: 'nearest', behavior: 'auto' })
}
</script>

<template>
  <div class="@container/thread flex min-h-0 min-w-0 flex-1" data-testid="task-thread">
    <div
      class="flex min-h-0 min-w-0 flex-1 flex-col [--thread-lane:62rem] [--thread-padding:1rem] @min-[60rem]/thread:[--thread-padding:1.5rem]"
      :style="{ '--thread-lane-left': laneInsets.left, '--thread-lane-right': laneInsets.right }"
    >
      <div class="@min-[60rem]/thread:hidden">
        <ThreadPlanRail variant="strip" :task-id="taskId" :groups="groups" :position="position" :waiting="waiting" />
      </div>

      <ThreadFullChat v-if="fullChatOpen && session" ref="fullChat" :session="session" @back="leaveFullChat" />

      <div v-show="!fullChatOpen" class="relative min-h-0 flex-1">
        <div
          ref="scroller"
          class="focus-ring h-full overflow-y-auto px-(--thread-padding) py-3 [scrollbar-gutter:stable_both-edges]"
          role="log"
          aria-label="Task thread"
          aria-live="off"
          tabindex="0"
          data-testid="thread-log"
          @scroll.passive="onScroll"
          @keydown="walk"
        >
          <ol ref="list" class="mx-auto flex max-w-(--thread-lane) flex-col">
            <template v-for="segment in segments" :key="segment.key">
              <ThreadDivider v-if="segment.divider" :divider="segment.divider" />
              <template v-for="(entry, place) in segment.entries" :key="entry.key">
                <template v-if="entry.type === 'terminalStretch'">
                  <ThreadTerminalStretch :stretch="entry" :provider="providerOf(segment)" />
                  <ThreadEntryRow
                    v-for="milestone in milestonesOf(entry)"
                    :key="milestone.key"
                    :entry="milestone"
                    :first="false"
                    :last="false"
                    :arriving="false"
                  />
                </template>
                <ThreadEntryRow
                  v-else-if="entry.type !== 'divider'"
                  :entry="entry"
                  :first="place === 0 && segment.divider === null"
                  :last="entry.key === lastKey"
                  :arriving="arriving.has(entry.key)"
                  :can-open-full-chat="session !== null"
                  @open-full-chat="openFullChat"
                />
              </template>
              <ThreadEarlierSession v-if="segment.wordsGone" />
            </template>
          </ol>
        </div>
        <button
          v-if="!stuck"
          type="button"
          class="focus-ring key-gold absolute bottom-3 left-1/2 h-7 -translate-x-1/2 cursor-pointer rounded-key px-3 text-caption font-semibold"
          data-testid="thread-jump-to-latest"
          @click="jumpToLatest"
        >
          Jump to latest<template v-if="unseen > 0"> · {{ unseen }} new</template>
        </button>
      </div>

      <ThreadComposer
        :task-id="taskId"
        :session="session"
        :status="status"
        :terminal="liveTerminal"
        :position="position"
        :on-opened="onOpened"
      />
    </div>

    <div class="hidden @min-[60rem]/thread:block">
      <ThreadPlanRail variant="rail" class="h-full" :task-id="taskId" :groups="groups" :position="position" :waiting="waiting" />
    </div>
  </div>
</template>
