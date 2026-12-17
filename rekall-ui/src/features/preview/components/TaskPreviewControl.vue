<script setup lang="ts">
import { computed, ref } from 'vue'
import { useExternalLink } from '@/composables/useExternalLink'
import { isEpic, type Task } from '@/features/catalog/model/catalog'
import { usePreviewStore } from '@/features/preview/store/usePreviewStore'
import { useToastStore } from '@/stores/toast.store'

const props = defineProps<{ task: Task }>()
const previewStore = usePreviewStore()
const toast = useToastStore()
const { follow } = useExternalLink()

const preview = computed(() => isEpic(props.task) ? null : previewStore.forTask(props.task.id))
const stopping = ref(false)

async function stop(): Promise<void> {
  if (stopping.value) return
  stopping.value = true
  try {
    await previewStore.stop(props.task.id)
  } catch (failure) {
    toast.notifyError(failure)
  } finally {
    stopping.value = false
  }
}
</script>

<template>
  <div v-if="preview" class="inline-flex shrink-0 items-center gap-1" data-testid="task-preview-control">
    <a
      :href="preview.browserUrl"
      target="_blank"
      rel="noopener noreferrer"
      class="focus-ring key-quiet inline-flex h-7 shrink-0 items-center gap-1.5 rounded-key px-2.5 text-small font-medium"
      title="Open mockup in the browser"
      @click="follow($event, preview.browserUrl)"
      data-testid="open-preview-link"
    >
      <span class="size-1.5 shrink-0 rounded-full bg-safe" aria-hidden="true" />
      <span>Open mockup</span>
      <span
        v-if="preview.commentsSent > 0"
        class="inline-flex min-w-4 items-center justify-center rounded-full bg-surface-raised px-1.5 font-mono text-micro leading-4 text-text-muted"
        data-testid="preview-comment-count"
      >
        <span class="sr-only">Comments sent:</span>
        {{ preview.commentsSent }}
      </span>
      <svg class="size-3 shrink-0 text-text-muted" viewBox="0 0 12 12" fill="none" aria-hidden="true">
        <path
          d="M9.4 6.9v2a1.1 1.1 0 0 1-1.1 1.1H3a1.1 1.1 0 0 1-1.1-1.1V3.6A1.1 1.1 0 0 1 3 2.5h2"
          stroke="currentColor"
          stroke-width="1.1"
          stroke-linecap="round"
        />
        <path
          d="M7.2 2.1H10v2.8"
          stroke="currentColor"
          stroke-width="1.2"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
        <path d="M10 2.1 5.7 6.4" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" />
      </svg>
    </a>
    <button
      type="button"
      class="focus-ring key-quiet inline-flex h-7 shrink-0 items-center justify-center rounded-key px-2 text-small text-text-muted hover:text-text disabled:cursor-not-allowed disabled:opacity-60"
      :disabled="stopping"
      aria-label="Stop mockup review"
      title="Stop mockup review"
      data-testid="stop-preview-button"
      @click="stop"
    >
      Stop
    </button>
  </div>
</template>
