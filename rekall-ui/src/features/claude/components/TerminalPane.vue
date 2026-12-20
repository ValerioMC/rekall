<script setup lang="ts">
import TerminalConnectionChips from '@/features/connection/components/TerminalConnectionChips.vue'
import { computed, onMounted, ref, watch } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import CopyAnchorButton from '@/components/console/CopyAnchorButton.vue'
import RunHereProviderMark from '@/features/claude/components/RunHereProviderMark.vue'
import SessionProviderMark from '@/features/claude/components/SessionProviderMark.vue'
import SessionSwitcher from '@/features/claude/components/SessionSwitcher.vue'
import { AsyncTerminalScreen as TerminalScreen } from '@/features/claude/components/AsyncTerminalScreen'
import { storeToRefs } from 'pinia'
import { useConsoleStore } from '@/stores/console.store'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { useStartTaskOnRun } from '@/features/catalog/composables/useStartTaskOnRun'
import { launchChoices } from '@/common/config/session-launch'
import { useOpenSessionInPane } from '@/features/claude/composables/useOpenSessionInPane'
import { useWorkProvider } from '@/features/claude/composables/useWorkProvider'
import { SESSION_PROVIDER_LABEL, SESSION_WORKFLOW_LABEL } from '@/features/claude/model/session-provider'
import type { TerminalEndedFrame } from '@/features/claude/model/terminal'

const store = useConsoleStore()
const terminals = useTerminalStore()
const { selectedTask } = storeToRefs(store)
const { activeTerminal, activeTerminalId } = storeToRefs(terminals)
const { run, isRunning } = useAsyncAction()
const { startOnRun } = useStartTaskOnRun()

const launchProvider = useWorkProvider(() => selectedTask.value?.id ?? null)
const connected = ref(false)
const ended = ref<{ exitCode: number; detail: string } | null>(null)

const openInPane = useOpenSessionInPane()
const folder = computed(() => selectedTask.value?.projectRepoFolder ?? null)
const status = computed(() => ended.value || !activeTerminal.value?.live ? 'Ended' : connected.value ? 'Connected' : 'Connecting')

const otherSessions = computed(() => terminals.switchableSessions(activeTerminalId.value))

function onEnded(frame: TerminalEndedFrame): void {
  ended.value = { exitCode: frame.exitCode, detail: frame.detail }
  const endedTerminal = activeTerminal.value
  if (activeTerminalId.value) terminals.markEnded(activeTerminalId.value)
  if (endedTerminal?.taskId)
    void run(() => terminals.followNextSession(endedTerminal.taskId!, endedTerminal.id))
}

watch(activeTerminalId, () => (ended.value = null))

async function openHere(): Promise<void> {
  const task = selectedTask.value
  if (!task || !folder.value) return
  const opened = await run(
    () =>
      terminals.openForTask(task.id, {
        ...launchChoices(launchProvider.value),
        kind: 'TERMINAL'
      }),
    'Terminal opened'
  )
  if (opened) void startOnRun(task.id)
}

async function restart(): Promise<void> {
  const current = activeTerminal.value
  if (!current?.taskId) return
  const taskId = current.taskId
  await run(async () => {
    await terminals.close(current.id)
    await terminals.openForTask(taskId, {
      provider: current.provider,
      skipPermissions: current.skipPermissions,
      model: current.model ?? undefined,
      effort: current.effort ?? undefined,
      kind: current.kind
    })
  }, 'Terminal restarted')
}

async function closeActive(): Promise<void> {
  const current = activeTerminalId.value
  if (!current) return
  await run(() => terminals.close(current))
}

function pickForTask(): void {
  const live = terminals.liveTerminalForTask(selectedTask.value?.id ?? null)
  terminals.select(live ? live.id : null)
}

onMounted(async () => {
  await run(() => terminals.load())
  pickForTask()
})

watch(
  () => selectedTask.value?.id ?? null,
  async (taskId) => {
    if (taskId) await run(() => terminals.load())
    pickForTask()
  }
)
</script>

<template>
  <section class="flex min-h-0 w-full min-w-0 flex-1 flex-col bg-canvas" aria-label="Terminal">
    <p v-if="!selectedTask" class="px-9 py-12 text-body text-text-muted">
      Pick a task to open a terminal on it.
    </p>

    <template v-else>
      <header class="shrink-0 border-b border-border px-5 py-3">
        <div class="flex flex-wrap items-start gap-x-4 gap-y-2">
          <div class="min-w-0 flex-1">
            <div class="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-1">
              <h2 class="min-w-0 text-heading font-semibold text-text">
                <RouterLink :to="{ name: 'task', params: { id: selectedTask.id } }" class="focus-ring rounded-control hover:text-anchor hover:underline [overflow-wrap:anywhere]">
                  {{ selectedTask.title }}
                </RouterLink>
              </h2>
              <span v-if="activeTerminal" class="shrink-0 text-small font-medium" :class="status === 'Connected' ? 'text-safe' : 'text-text-muted'" data-testid="terminal-status">
                {{ status }}
              </span>
            </div>
            <div class="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-caption text-text-muted">
              <span class="inline-flex items-center gap-1.5">
                <SessionProviderMark :provider="activeTerminal?.provider ?? launchProvider" :size="12" />
                {{ SESSION_PROVIDER_LABEL[activeTerminal?.provider ?? launchProvider] }} terminal
              </span>
              <span class="min-w-0 font-mono text-anchor [overflow-wrap:anywhere]">{{ selectedTask.anchor }}</span>
              <CopyAnchorButton :anchor="selectedTask.anchor" class="!size-5" data-testid="copy-terminal-anchor" />
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            <SessionSwitcher v-if="otherSessions.length > 0" :sessions="otherSessions" @switch="openInPane" />
            <template v-if="activeTerminal">
              <AppButton size="sm" :disabled="isRunning" data-testid="terminal-restart" @click="restart">Restart</AppButton>
              <AppButton size="sm" :variant="status === 'Ended' ? 'quiet' : 'danger-quiet'" :disabled="isRunning" data-testid="terminal-close" @click="closeActive">
                {{ status === 'Ended' ? 'Close output' : 'Close session' }}
              </AppButton>
            </template>
            <AppButton
              v-else
              variant="primary"
              size="sm"
              :disabled="isRunning || !folder"
              :aria-label="`Run here in ${SESSION_PROVIDER_LABEL[launchProvider]}`"
              data-testid="terminal-open"
              @click="openHere"
            >
              Run here
              <RunHereProviderMark :provider="launchProvider" />
            </AppButton>
          </div>
        </div>
        <div v-if="activeTerminal" class="mt-2 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 border-t border-border pt-2 text-small text-text-muted">
          <span class="shrink-0" :class="activeTerminal.skipPermissions ? 'text-warn' : ''">
            {{ activeTerminal.skipPermissions ? 'Permissions skipped' : 'Permissions on' }}
          </span>
          <TerminalConnectionChips :terminal-id="activeTerminal.id" :project-id="activeTerminal.projectId" :connections="activeTerminal.connections" />
          <code class="min-w-0 font-mono text-caption [overflow-wrap:anywhere]" data-testid="terminal-working-folder">{{ activeTerminal.workingDir }}</code>
        </div>
      </header>

      <div class="relative min-h-0 flex-1 bg-[#0b0b0d]">
        <Transition name="fade-quick">
          <div
            v-if="!activeTerminal"
            class="absolute inset-0 grid place-items-center px-9 text-center"
          >
          <div class="flex max-w-[460px] flex-col items-center">
            <!-- A window with a prompt and a caret at rest: what will open here, drawn still,
                 because nothing is running yet and a mark that moved would say otherwise. -->
            <span
              class="mb-5 flex h-[54px] w-[78px] flex-col overflow-hidden rounded-[10px] border border-border-strong bg-surface shadow-lift"
              aria-hidden="true"
            >
              <span class="flex h-3.5 shrink-0 items-center gap-[3px] border-b border-border px-1.5">
                <span class="size-[4px] rounded-full bg-border-strong" />
                <span class="size-[4px] rounded-full bg-border-strong" />
                <span class="size-[4px] rounded-full bg-border-strong" />
              </span>
              <span class="flex flex-1 items-center gap-1.5 px-2.5 font-mono text-[11px] text-anchor/70">
                &rsaquo;
                <span class="h-[11px] w-[3px] rounded-[1px] bg-anchor/50" />
              </span>
            </span>
            <h3 class="text-title font-semibold tracking-[-0.015em] text-text">
              No terminal open on this task
            </h3>
            <p class="mt-2 text-body leading-relaxed text-text-muted">
              Opening one starts <code class="text-anchor/80">{{ launchProvider.toLowerCase() }}</code> in a pseudo-terminal in
              <span v-if="folder" class="font-mono text-small text-text [overflow-wrap:anywhere]">{{ folder }}</span>
              <template v-else>this project's folder</template>, loads the task context with
              <code class="text-anchor/80">{{ SESSION_WORKFLOW_LABEL[launchProvider] }}</code>, and hands it to you.
            </p>
            <RouterLink
              v-if="!folder"
              :to="`/projects/${selectedTask.projectId}`"
              class="focus-ring mt-4 inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border border-warn/40 bg-warn-soft px-3 py-1.5 text-[11.5px] font-medium text-warn transition-colors hover:border-warn"
              data-testid="terminal-set-folder"
            >
              Set this project's folder on its page first
              <span aria-hidden="true">&rarr;</span>
            </RouterLink>
          </div>
          </div>
        </Transition>
        <div class="absolute inset-0 px-3 py-2">
          <TerminalScreen :terminal-id="activeTerminalId" @ended="onEnded" @connection="connected = $event" />
        </div>
      </div>
    </template>
  </section>
</template>
