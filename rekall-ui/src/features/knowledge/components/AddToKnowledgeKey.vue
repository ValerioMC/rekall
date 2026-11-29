<script setup lang="ts">
import { computed } from 'vue'
import KnowledgeGlyph from '@/features/knowledge/components/KnowledgeGlyph.vue'
import { launchChoices } from '@/common/config/session-launch'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { useOpenSessionInPane } from '@/features/claude/composables/useOpenSessionInPane'
import { useRunProvider } from '@/features/claude/composables/useRunProvider'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import { TASK_WITHOUT_FOLDER } from '@/features/knowledge/lib/task-session-refusal'
import { useToastStore } from '@/stores/toast.store'
import type { TaskId } from '@/model/branded'

/** Opens a session that proposes what a task, or one of its steps, adds to the project's knowledge base. */
const props = withDefaults(
  defineProps<{
    taskId: TaskId
    folder: string | null
    /** The step's number on the checklist; `null` asks for the whole task. */
    step?: number | null
  }>(),
  { step: null }
)

const terminals = useTerminalStore()
const toast = useToastStore()
const openInPane = useOpenSessionInPane()
const provider = useRunProvider(() => props.taskId)
const { run, isRunning } = useAsyncAction()

const asked = computed(() => (props.step === null ? 'this task' : 'this step'))
const hint = computed(() =>
  props.folder ? `A session proposes what ${asked.value} adds to the knowledge base` : TASK_WITHOUT_FOLDER
)

async function add(): Promise<void> {
  const step = props.step === null ? {} : { step: props.step }
  const opened = await run(() => terminals.openForTask(props.taskId, { ...launchChoices(provider.value), mode: 'ENRICH', ...step }))
  if (!opened) return
  if (opened.kind === 'CHAT') openInPane(opened)
  toast.notify(`A session is working out what ${asked.value} adds to the knowledge base.`)
}
</script>

<template>
  <span class="inline-flex shrink-0" :title="hint">
    <button
      type="button"
      class="key-quiet focus-ring inline-flex h-7 items-center gap-1.5 rounded-key px-2.5 text-small font-medium disabled:cursor-not-allowed disabled:opacity-60"
      :disabled="!folder || isRunning"
      :aria-busy="isRunning || undefined"
      :aria-label="`Add ${asked} to the knowledge base`"
      data-testid="add-to-knowledge"
      @click="add"
    >
      <span v-if="isRunning" class="size-3 animate-spin rounded-full border-[1.6px] border-current/25 border-t-current" aria-hidden="true" />
      <KnowledgeGlyph v-else shape="BOOK" class="size-3.5" />
      <span data-label>Add to knowledge</span>
    </button>
  </span>
</template>
