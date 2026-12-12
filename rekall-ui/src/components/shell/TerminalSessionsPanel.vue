<script setup lang="ts">
import { computed, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import { useToastStore } from '@/stores/toast.store'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { useOpenSession } from '@/features/claude/composables/useOpenSession'
import { sessionTitle } from '@/common/format/session-title'
import { recordLatestCommit } from '@/features/commits/api/commitReference.api'
import SessionProviderMark from '@/features/claude/components/SessionProviderMark.vue'
import SessionProviderWatermark from '@/features/claude/components/SessionProviderWatermark.vue'
import { SESSION_PROVIDER_LABEL } from '@/features/claude/model/session-provider'
import SessionStateLine from '@/features/thread/components/SessionStateLine.vue'
import { useStatuses } from '@/features/thread/composables/useStatuses'
import type { TaskStatus } from '@/features/thread/lib/status-of-task'
import DockEntry from './DockEntry.vue'
import DockPanel from './DockPanel.vue'
import TerminalConnectionChips from '@/features/connection/components/TerminalConnectionChips.vue'
import type { Terminal } from '@/features/claude/model/terminal'
import type { TerminalId } from '@/model/branded'

const emit = defineEmits<{ close: []; float: [terminal: Terminal] }>()

const terminals = useTerminalStore()
const toast = useToastStore()
const { terminals: allTerminals } = storeToRefs(terminals)
const { run } = useAsyncAction()
const openSession = useOpenSession()
const { statuses, now } = useStatuses(null)

const live = computed(() => allTerminals.value.filter((terminal) => terminal.live))

const sorted = computed(() => [...live.value].sort((a, b) => b.startedAt.localeCompare(a.startedAt)))

const groups = computed(() =>
  [
    { id: 'task', title: 'Working on a task', terminals: sorted.value.filter((terminal) => terminal.taskId) },
    { id: 'project', title: 'Not on a task', terminals: sorted.value.filter((terminal) => !terminal.taskId) }
  ].filter((group) => group.terminals.length)
)

function statusOf(terminal: Terminal): TaskStatus | null {
  return statuses.value.find((status) => status.key === (terminal.taskId ?? terminal.id)) ?? null
}

function jumpTo(terminal: Terminal): void {
  if (terminal.kind === 'TERMINAL' && terminal.taskId) emit('float', terminal)
  else openSession(terminal)
  emit('close')
}

const stoppingId = ref<TerminalId | null>(null)

async function stop(id: TerminalId): Promise<void> {
  if (stoppingId.value === id) return
  stoppingId.value = id
  try {
    await run(() => terminals.close(id))
  } finally {
    if (stoppingId.value === id) stoppingId.value = null
  }
}

// The commit's own subject line is the comment: same lookup `rekall_record_commit` uses from
// inside the session, triggered here instead of after a `git commit` the console never sees.
async function logCommit(terminal: Terminal): Promise<void> {
  const taskId = terminal.taskId
  if (!taskId) return
  const logged = await run(() => recordLatestCommit(taskId, null))
  if (logged) toast.notify(`Logged “${logged.comment}”.`)
}
</script>

<template>
  <DockPanel
    panel-id="dock-panel-sessions"
    title="All sessions"
    :count="live.length"
    tint="session"
    @close="emit('close')"
  >
    <template v-for="group in groups" :key="group.id">
      <li
        class="px-2.5 pb-1 pt-2.5 text-caption font-medium text-text-subtle"
        :data-testid="`terminal-dock-group-${group.id}`"
      >
        {{ group.title }}
      </li>
      <DockEntry
        v-for="terminal in group.terminals"
        :key="terminal.id"
        :project-id="terminal.projectId"
        :title="sessionTitle(terminal)"
        jump-test-id="terminal-dock-jump"
        data-testid="terminal-dock-row"
        @jump="jumpTo(terminal)"
      >
        <template #watermark>
          <SessionProviderWatermark :provider="terminal.provider" />
        </template>
        <p class="mt-0.5 truncate font-mono text-caption text-anchor">{{ terminal.anchors }}</p>
        <div class="mt-1.5 flex min-h-6 items-center gap-2 text-caption text-text-muted">
          <span class="flex items-center gap-1.5 whitespace-nowrap" data-testid="terminal-dock-provider">
            <SessionProviderMark :provider="terminal.provider" :size="12" />
            {{ SESSION_PROVIDER_LABEL[terminal.provider] }}
          </span>
          <span v-if="terminal.skipPermissions" class="whitespace-nowrap text-text-subtle">skip perms</span>
          <span class="flex-1" />
          <button
            v-if="terminal.taskId"
            class="focus-ring relative grid size-6 shrink-0 place-items-center rounded-full text-text-subtle transition-colors hover:bg-surface-hover hover:text-anchor"
            :aria-label="`Log the latest commit for ${sessionTitle(terminal)}`"
            title="Log the latest commit"
            data-testid="terminal-dock-log-commit"
            @click="logCommit(terminal)"
          >
            <svg
              class="size-3"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              stroke-width="1.4"
              aria-hidden="true"
            >
              <circle cx="8" cy="8" r="2.75" />
              <path d="M1 8h3.2M11.8 8H15" stroke-linecap="round" />
            </svg>
          </button>
          <button
            class="flat-control-feedback focus-ring relative grid size-6 shrink-0 place-items-center rounded-full text-text-subtle hover:bg-danger-soft hover:text-danger disabled:opacity-50"
            :aria-label="`Stop ${sessionTitle(terminal)}`"
            :aria-busy="stoppingId === terminal.id"
            :disabled="stoppingId === terminal.id"
            data-testid="terminal-dock-stop"
            @click="stop(terminal.id)"
          >
            <svg class="size-3" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
              <rect x="4" y="4" width="8" height="8" rx="1.5" />
            </svg>
          </button>
        </div>
        <SessionStateLine v-if="statusOf(terminal)" class="mt-1" :status="statusOf(terminal)!" :now="now" />
        <TerminalConnectionChips
          v-if="terminal.connections.length"
          class="relative mt-1"
          :terminal-id="terminal.id"
          :project-id="terminal.projectId"
          :connections="terminal.connections"
        />
      </DockEntry>
    </template>
  </DockPanel>
</template>
