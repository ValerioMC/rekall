<script setup lang="ts">
import AppButton from '@/components/ui/AppButton.vue'
import ChatGlyph from './ChatGlyph.vue'
import { useRunHere } from '@/features/chat/composables/useRunHere'
import RunHereProviderMark from '@/features/claude/components/RunHereProviderMark.vue'
import { SESSION_PROVIDER_LABEL } from '@/features/claude/model/session-provider'
import type { Terminal } from '@/features/claude/model/terminal'

/** The selected task has no chat session: what it would show, and the way to start one. */
const props = defineProps<{
  /** Called, not emitted: the new chat can take this view off screen before the server answers. */
  onOpened: (session: Terminal) => void
}>()

const { selectedTask, provider, folder, isRunning, openHere } = useRunHere((session) => props.onOpened(session))
</script>

<template>
  <div class="grid min-h-0 flex-1 place-items-center px-6 py-6 text-center" data-testid="chat-empty">
    <div class="flex flex-col items-center">
      <span
        class="grid h-[52px] w-16 place-items-center rounded-card border border-border-strong bg-surface text-text-subtle"
        aria-hidden="true"
      >
        <ChatGlyph class="size-7" />
      </span>
      <h3 class="mt-4 text-title font-semibold text-text">No chat session on this task</h3>
      <p class="mt-2 mb-4 max-w-[46ch] text-small leading-relaxed text-text-muted">
        Start {{ SESSION_PROVIDER_LABEL[provider] }} in this project and load the task context.
      </p>
      <AppButton
        v-if="selectedTask && folder"
        variant="primary"
        class="h-9 px-4"
        :loading="isRunning"
        :aria-label="`Run here in ${SESSION_PROVIDER_LABEL[provider]}`"
        data-testid="chat-open"
        @click="openHere"
      >
        Run here
        <RunHereProviderMark :provider="provider" />
      </AppButton>
      <RouterLink
        v-else-if="selectedTask"
        :to="`/projects/${selectedTask.projectId}`"
        class="focus-ring inline-flex items-center gap-1.5 rounded-control border border-warn/40 bg-warn-soft px-3 py-1.5 text-caption font-medium text-warn"
        data-testid="chat-set-folder"
      >
        Set this project's folder on its page first
        <span aria-hidden="true">&rarr;</span>
      </RouterLink>
    </div>
  </div>
</template>
