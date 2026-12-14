<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { useOpenSession } from '@/features/claude/composables/useOpenSession'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import type { TaskStatus } from '../lib/status-of-task'

/**
 * What can be done with the session behind a peek. Open terminal and Close session exist only while
 * the session is live, and Open terminal only for a terminal session.
 */
const props = defineProps<{ status: TaskStatus }>()

const emit = defineEmits<{ close: []; 'open-thread': [] }>()

const router = useRouter()
const terminals = useTerminalStore()
const openSession = useOpenSession()
const { run } = useAsyncAction()

const stopping = ref(false)

const session = computed(() => props.status.session)
const opensTerminal = computed(() => session.value.live && session.value.kind === 'TERMINAL')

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
</template>
