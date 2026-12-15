<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { useOpenSession } from '@/features/claude/composables/useOpenSession'
import { useStartStepsStore } from '@/features/claude/store/startSteps.store'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import { useConsoleStore } from '@/stores/console.store'
import { useStatuses } from '../composables/useStatuses'
import { offersStartSteps } from '../lib/plan-handoff'
import type { TaskStatus } from '../lib/status-of-task'

/**
 * What can be done with the session behind a peek. Open terminal and Close session exist only while
 * the session is live, and Open terminal only for a terminal session. Start steps runs the whole
 * task in a live plan session that left steps ready; it is the gold key unless the bar holds the amber one.
 */
const props = defineProps<{ status: TaskStatus }>()

const emit = defineEmits<{ close: []; 'open-thread': [] }>()

const router = useRouter()
const terminals = useTerminalStore()
const openSession = useOpenSession()
const store = useConsoleStore()
const { run } = useAsyncAction()
const handoff = useStartStepsStore()
const { statuses } = useStatuses(null)

const stopping = ref(false)

const session = computed(() => props.status.session)
const starting = computed(() => session.value.taskId !== null && handoff.startingTasks.has(session.value.taskId))
const opensTerminal = computed(() => session.value.live && session.value.kind === 'TERMINAL')
const taskSteps = computed(() => store.steps.filter((step) => step.taskId === props.status.taskId))
const offersSteps = computed(() => offersStartSteps(session.value, taskSteps.value))
const openStepCount = computed(() => taskSteps.value.filter((step) => step.state === 'OPEN').length)
const amberHeldInBar = computed(() => statuses.value[0]?.action != null)

function openTask(): void {
  void router.push(`/task/${props.status.taskId}`)
  emit('close')
}

function openTerminal(): void {
  openSession(session.value)
  emit('close')
}

async function closeSession(): Promise<void> {
  if (stopping.value) return
  stopping.value = true
  try {
    await run(() => terminals.close(session.value.id))
  } finally {
    stopping.value = false
  }
}
</script>

<template>
  <div class="flex shrink-0 items-center gap-0.5 border-b border-border px-2.5 py-1.5" role="group" aria-label="Session actions" data-testid="thread-peek-actions">
    <AppButton
      variant="quiet"
      size="sm"
      title="Open the full thread (Shift+Enter)"
      aria-keyshortcuts="Shift+Enter"
      data-testid="thread-peek-full"
      @click="emit('open-thread')"
    >
      Full thread
    </AppButton>
    <AppButton v-if="status.taskId" variant="quiet" size="sm" data-testid="thread-peek-open-task" @click="openTask">Open task</AppButton>
    <AppButton v-if="opensTerminal" variant="quiet" size="sm" data-testid="thread-peek-open-terminal" @click="openTerminal">Open terminal</AppButton>
    <template v-if="session.live">
      <span class="min-w-3 flex-1" />
      <span class="mr-2 h-5 w-px bg-border-strong" aria-hidden="true" />
      <AppButton variant="danger" size="sm" :loading="stopping" data-testid="thread-peek-close-session" @click="closeSession">Close session</AppButton>
    </template>
  </div>
  <div v-if="offersSteps" class="flex shrink-0 items-center gap-3 border-b border-border bg-canvas px-3.5 py-2.5" data-testid="thread-peek-handoff">
    <p class="min-w-0 flex-1">
      <strong class="block text-small font-semibold text-text">The plan ended with {{ openStepCount }} {{ openStepCount === 1 ? 'step' : 'steps' }}</strong>
      <span class="mt-px block text-caption leading-snug text-text-muted">
        Start steps runs <code class="font-mono text-anchor">/rk task:{{ status.code }}</code> in this session: the whole task, from the first step.
      </span>
    </p>
    <AppButton
      class="min-w-28 shrink-0"
      :variant="amberHeldInBar ? 'secondary' : 'primary'"
      :loading="starting"
      data-testid="thread-peek-start-steps"
      @click="handoff.startSteps(session)"
    >{{ starting ? 'Starting…' : 'Start steps' }}</AppButton>
    <span class="sr-only" role="status">{{ starting ? 'Starting steps…' : '' }}</span>
  </div>
</template>
