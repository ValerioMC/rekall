<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useConsoleStore } from '@/stores/console.store'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import { useChatStore } from '@/features/chat/store/chat.store'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { launchChoices, preferredProvider, type LaunchChoices } from '@/common/config/session-launch'
import { useToastStore } from '@/stores/toast.store'
import { sessionAtWork } from '@/model/session-at-work'
import { NOTHING_TO_RUN_MESSAGE, nothingToRun } from '@/model/nothing-to-run'
import StepSeal from '@/features/steps/components/StepSeal.vue'
import RunHereProviderMark from '@/features/claude/components/RunHereProviderMark.vue'
import RunMenuArrow from '@/features/claude/components/RunMenuArrow.vue'
import ReplanConfirm from '@/features/claude/components/ReplanConfirm.vue'
import { usePlanTask } from '@/features/claude/composables/usePlanTask'
import { useNextSessionProvider } from '@/features/claude/composables/useNextSessionProvider'
import { useWorkProvider } from '@/features/claude/composables/useWorkProvider'
import { SESSION_PROVIDER_LABEL } from '@/features/claude/model/session-provider'
import { useOpenSessionInPane } from '@/features/claude/composables/useOpenSessionInPane'
import type { RunMenuAction } from '@/features/claude/model/runMenu'
import type { Terminal } from '@/features/claude/model/terminal'
import type { Task } from '@/features/catalog/model/catalog'
import QueueLaunchDialog from '@/features/queue/components/QueueLaunchDialog.vue'
import { queueSessionBlocker } from '@/features/queue/model/queue-launch'
import { useRunQueueStore } from '@/features/queue/store/runQueue.store'
import { queuePlacement, type QueueTaskRequest } from '@/features/queue/model/runQueue'
import { useReleaseOnRun } from '@/features/graph/composables/useReleaseOnRun'
import { useStartTaskOnRun } from '@/features/catalog/composables/useStartTaskOnRun'
import type { TaskId } from '@/model/branded'

/**
 * Starts the task's session: a chat opens full-size, a terminal leaves the pane it was pressed on
 * in place, with the sessions dock as the way back to it. One glyph that changes: `idle` a play
 * mark, `launching` the mark runs out through the edge, `waiting` an open ring turning while the
 * server answers, `done` the amber seal stamped in as a completed step's is, `working` the running
 * step's own seal turning until the session claims the work or ends. `done` and `working` share the
 * pressed key. Only `idle` takes a press.
 * Its arrow also discusses the task, always, and plans it: a flow only while the task has no steps,
 * a replan only while draft or open steps can be replaced.
 */
const props = withDefaults(
  defineProps<{
    taskId: TaskId
    folder: string | null
    missingHint?: string
    tone?: 'primary' | 'secondary'
  }>(),
  { missingHint: "Set this project's folder on its page to open a terminal from it", tone: 'primary' }
)

type LaunchPhase = 'idle' | 'launching' | 'waiting' | 'done'
type ButtonPhase = LaunchPhase | 'working'

/** Long enough for the play mark to clear the button before the ring takes its place. */
const TRAVEL_MS = 380
const DONE_HOLD_MS = 1200
/** How long `working` holds after a launch while the server's RUNNING mark is still on its way. */
const HANDOFF_MS = 8000
const PLAN_MISSING_HINT = "Set this project's folder on its page to plan from it"

const console_ = useConsoleStore()
const terminals = useTerminalStore()
const chat = useChatStore()
const toast = useToastStore()
const runQueue = useRunQueueStore()
const { run } = useAsyncAction()
const { releaseBeforeRun } = useReleaseOnRun()
const { startOnRun } = useStartTaskOnRun()
const openInPane = useOpenSessionInPane()
const { tasks, steps } = storeToRefs(console_)
const { terminals: openTerminals } = storeToRefs(terminals)

const provider = useWorkProvider(() => props.taskId)
const plannedProvider = useNextSessionProvider(() => props.taskId)
const plannedForNextSession = computed(
  () => plannedProvider.value !== null && !terminals.terminalForTask(props.taskId)?.worksSteps
)
const topBarDiffers = computed(() => plannedForNextSession.value && preferredProvider() !== provider.value)

const planTask = usePlanTask(
  () => props.taskId,
  () => props.folder,
  PLAN_MISSING_HINT
)

const launchPhase = ref<LaunchPhase>('idle')
const preparing = ref(false)
const queueTask = ref<Task | null>(null)
const handingOff = ref(false)
const returning = ref(false)
const pendingTimers = new Set<number>()

const ready = computed(() => Boolean(props.folder))
const atWork = computed(() =>
  sessionAtWork(tasks.value.find((task) => task.id === props.taskId) ?? null, steps.value, openTerminals.value)
)
const chatExecuting = computed(() => chat.executionRunning(props.taskId))
const phase = computed<ButtonPhase>(() => {
  if (launchPhase.value !== 'idle') return launchPhase.value
  return atWork.value || chatExecuting.value || handingOff.value ? 'working' : 'idle'
})
const runLabel = computed(() => {
  if (phase.value === 'working') return 'Working'
  const providerName = SESSION_PROVIDER_LABEL[provider.value]
  return plannedForNextSession.value ? `Run here: opens the next session in ${providerName}` : `Run here in ${providerName}`
})
const busy = computed(() => preparing.value || planTask.isRunning.value || phase.value !== 'idle')
/** The key sits pressed in while the seal stamps and for as long as Claude works. */
const pressed = computed(() => phase.value === 'done' || phase.value === 'working')
const keyClass = computed(() => {
  if (!ready.value) return 'bg-transparent text-text-subtle transition-colors hover:bg-surface-raised hover:text-text-muted'
  if (pressed.value) return 'key-lit'
  return props.tone === 'secondary' ? 'key-slate' : 'key-gold font-semibold'
})

const taskSteps = computed(() => steps.value.filter((step) => step.taskId === props.taskId))
const replaceableSteps = computed(() => taskSteps.value.filter((step) => step.state === 'DRAFT' || step.state === 'OPEN').length)
const runActions: readonly RunMenuAction[] = ['RUN_IN_QUEUE']
const prepareActions = computed<readonly RunMenuAction[]>(() => [
  'DISCUSS',
  'PLAN',
  ...(replaceableSteps.value > 0 ? (['REPLAN'] as const) : [])
])

watch(atWork, (working) => {
  if (working) handingOff.value = false
})

watch(phase, (next, previous) => {
  returning.value = next === 'idle' && previous !== 'idle'
})

function pause(milliseconds: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => {
      pendingTimers.delete(timer)
      resolve()
    }, milliseconds)
    pendingTimers.add(timer)
  })
}

async function launch(): Promise<void> {
  if (busy.value) return
  if (!ready.value) {
    toast.notifyError(new Error(props.missingHint))
    return
  }
  preparing.value = true
  await releaseBeforeRun(props.taskId)
  preparing.value = false
  const task = tasks.value.find((candidate) => candidate.id === props.taskId) ?? null
  if (nothingToRun(task, steps.value)) {
    toast.notifyError(new Error(NOTHING_TO_RUN_MESSAGE))
    return
  }
  launchPhase.value = 'launching'
  const opening = run(openSessionHere)
  await pause(TRAVEL_MS)
  // Painted only if the server is still answering: a settled `opening` moves on in the same tick.
  launchPhase.value = 'waiting'
  const opened = await opening
  if (opened === null) {
    launchPhase.value = 'idle'
    return
  }
  void startOnRun(props.taskId)
  launchPhase.value = 'done'
  await pause(DONE_HOLD_MS)
  handingOff.value = !atWork.value && !chatExecuting.value
  launchPhase.value = 'idle'
  if (handingOff.value) {
    await pause(HANDOFF_MS)
    handingOff.value = false
  }
}

async function openSessionHere(): Promise<Terminal> {
  const opened = await terminals.openForTask(props.taskId, choicesForOpenSession())
  if (opened.kind === 'CHAT') {
    openInPane(opened)
    chat.beginExecution(opened.id)
  }
  return opened
}

function choicesForOpenSession(): LaunchChoices {
  const choices = launchChoices(provider.value)
  const open = terminals.terminalForTask(props.taskId)
  return open ? { ...choices, kind: open.kind } : choices
}

function configureQueueLaunch(): void {
  if (busy.value || queueTask.value) return
  if (!ready.value) {
    toast.notifyError(new Error(props.missingHint))
    return
  }
  queueTask.value = tasks.value.find((task) => task.id === props.taskId) ?? null
}

async function runInQueue(request: QueueTaskRequest): Promise<void> {
  await releaseBeforeRun(request.taskId)
  const task = tasks.value.find((candidate) => candidate.id === request.taskId) ?? null
  if (nothingToRun(task, steps.value)) throw new Error(NOTHING_TO_RUN_MESSAGE)
  const blocker = queueSessionBlocker(terminals.terminalForTask(request.taskId))
  if (blocker) throw new Error(blocker)
  await runQueue.runInQueue(request)
  toast.notify(queuePlacement(runQueue.queue, request.taskId, request.provider))
}

function showQueuedTask(): void {
  queueTask.value = null
  runQueue.openPanel()
}

function chooseFromMenu(action: RunMenuAction): void {
  if (action === 'RUN_IN_QUEUE') configureQueueLaunch()
  else planTask.start(action)
}

onBeforeUnmount(() => {
  pendingTimers.forEach((timer) => window.clearTimeout(timer))
  pendingTimers.clear()
})
</script>

<template>
  <div class="inline-flex shrink-0 items-center gap-1.5">
    <div class="inline-flex shrink-0 items-stretch gap-px">
      <button
        type="button"
        class="focus-ring relative inline-flex h-7 shrink-0 items-center gap-1.5 overflow-hidden rounded-key rounded-r-none px-2.5 text-small font-medium"
        :class="[keyClass, busy && 'cursor-default']"
        :aria-label="runLabel"
        :aria-busy="busy"
        :aria-disabled="busy"
        :title="
          phase === 'working'
            ? 'A session is working on this. This button becomes available once the work is claimed or the session ends.'
            : undefined
        "
        :data-phase="phase"
        data-testid="open-terminal"
        @click="launch()"
      >
        <span class="grid size-3.5 [&>*]:[grid-area:1/1]">
          <svg
            class="size-3.5"
            :class="{
              'run-play-return': phase === 'idle' && returning,
              'run-play-away': phase !== 'idle' && phase !== 'working',
              invisible: phase === 'working'
            }"
            viewBox="0 0 12 12"
            aria-hidden="true"
          >
            <path
              d="M3.4 1.9c0-.6.66-.97 1.17-.65l5.9 3.75c.47.3.47.99 0 1.29l-5.9 3.76c-.51.32-1.17-.05-1.17-.65Z"
              fill="currentColor"
            />
          </svg>
          <span
            v-if="phase === 'working'"
            class="run-working block size-4 place-self-center"
            aria-hidden="true"
          >
            <StepSeal state="RUNNING" />
          </span>
        </span>
        <span data-label class="grid [&>*]:[grid-area:1/1]">
          <span
            :class="{
              'run-label-return': phase === 'idle' && returning,
              'run-label-away': phase !== 'idle' && phase !== 'working',
              invisible: phase === 'working'
            }"
            >Run here</span
          >
          <span :class="phase === 'working' ? 'run-label-in' : 'invisible'" aria-hidden="true">Working</span>
        </span>
        <RunHereProviderMark v-if="phase === 'idle'" :provider="provider" />

        <span
          v-if="phase === 'waiting' || phase === 'done'"
          class="absolute inset-0 grid place-items-center"
          aria-hidden="true"
        >
          <span v-if="phase === 'done'" class="run-seal block size-[18px]">
            <StepSeal state="DONE" arriving />
          </span>
          <svg v-else class="size-4" viewBox="0 0 16 16" fill="none">
            <circle
              class="run-ring run-ring-open"
              cx="8"
              cy="8"
              r="6.4"
              pathLength="100"
              stroke="currentColor"
              stroke-width="1.4"
              stroke-linecap="round"
            />
          </svg>
        </span>

        <span class="sr-only" aria-live="polite">{{
          phase === 'done' ? 'Session started' : phase === 'working' ? 'Session is working' : ''
        }}</span>
      </button>
      <RunMenuArrow
        :task-id="taskId"
        :provider="provider"
        :top-bar-provider="topBarDiffers ? preferredProvider() : null"
        :key-class="keyClass"
        :busy="busy"
        :groups="[runActions, prepareActions]"
        @choose="chooseFromMenu"
      />
    </div>
  </div>

  <Teleport to="body">
    <Transition name="dialog">
      <QueueLaunchDialog
        v-if="queueTask"
        :task="queueTask"
        mode="run"
        :submit="runInQueue"
        @close="queueTask = null"
        @complete="showQueuedTask"
        @setup="queueTask = null"
      />
    </Transition>
  </Teleport>

  <Transition name="dialog">
    <ReplanConfirm
      v-if="planTask.isConfirmingReplan.value"
      v-model:message="planTask.missedMessage.value"
      :replaceable-steps="replaceableSteps"
      @cancel="planTask.cancelReplan"
      @confirm="planTask.confirmReplan"
    />
  </Transition>
</template>

<style scoped>
/* Accelerating, like something leaving: the mark eases out of rest and is gone past the edge. */
.run-play-away {
  animation: run-play-away var(--motion-slow) var(--ease-exit) forwards;
}

.run-label-away {
  animation: run-label-away var(--motion-quick) ease-out forwards;
}

.run-play-return,
.run-label-return {
  animation: fade-in var(--motion-move) ease-out;
}

/* The ring rotates about its own centre, not the SVG origin. */
.run-ring {
  transform-box: fill-box;
  transform-origin: center;
}

.run-ring-open {
  stroke-dasharray: 28 72;
  opacity: 0.8;
  animation: dial-sweep var(--motion-spin) linear infinite;
}

/* The bezel fades in under the seal's own stamp, so only the disc and the check carry the motion. */
.run-seal {
  animation: fade-in var(--motion-quick) ease-out both;
}

/* The key clips its overflow for the play mark's exit, so a seal's light must fade within the
   5px between seal and key edge, or it is cut into a band. */
.run-seal :deep(.seal[data-state]),
.run-working :deep(.seal[data-state]) {
  filter: drop-shadow(0 1px 1px rgb(0 0 0 / 0.6))
    drop-shadow(0 0 3px color-mix(in srgb, var(--seal) 45%, transparent));
}

.run-working,
.run-label-in {
  animation: fade-in var(--motion-move) ease-out both;
}

@keyframes run-play-away {
  0% {
    transform: translateX(0);
    opacity: 1;
  }
  70% {
    opacity: 1;
  }
  100% {
    transform: translateX(72px);
    opacity: 0;
  }
}

@keyframes run-label-away {
  to {
    opacity: 0;
    transform: translateX(6px);
  }
}

:root[data-motion='reduced'] .run-play-away,
:root[data-motion='reduced'] .run-label-away {
  animation: none;
  opacity: 0;
}

:root[data-motion='reduced'] .run-ring-open {
  animation: none;
}
</style>
