<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import { isEpic, type Task } from '@/features/catalog/model/catalog'
import { usePreviewStore } from '@/features/preview/store/usePreviewStore'
import { useToastStore } from '@/stores/toast.store'

/**
 * Task header control for starting, opening, and stopping an external-browser live preview.
 * Shown when the project opts into live preview or when a preview is already running for the task.
 */
const props = defineProps<{ task: Task }>()

const previewStore = usePreviewStore()
const toast = useToastStore()

const preview = computed(() => previewStore.forTask(props.task.id))
const visible = computed(() => !isEpic(props.task) && (props.task.projectLivePreview || preview.value !== null))

const rootEl = ref<HTMLElement | null>(null)
const inputEl = ref<HTMLInputElement | null>(null)
const popoverOpen = ref(false)
const targetUrl = ref('')
const starting = ref(false)
const stopping = ref(false)

watch(
  () => props.task.id,
  () => {
    popoverOpen.value = false
  }
)

watch(preview, (active) => {
  if (active) popoverOpen.value = false
})

function onDocumentClick(event: MouseEvent): void {
  if (!popoverOpen.value) return
  const target = event.target as Node | null
  if (target && rootEl.value?.contains(target)) return
  popoverOpen.value = false
}

function onDocumentKeydown(event: KeyboardEvent): void {
  if (popoverOpen.value && event.key === 'Escape') {
    popoverOpen.value = false
  }
}

watch(popoverOpen, (open) => {
  if (open) {
    document.addEventListener('mousedown', onDocumentClick)
    document.addEventListener('keydown', onDocumentKeydown)
  } else {
    document.removeEventListener('mousedown', onDocumentClick)
    document.removeEventListener('keydown', onDocumentKeydown)
  }
})

onBeforeUnmount(() => {
  document.removeEventListener('mousedown', onDocumentClick)
  document.removeEventListener('keydown', onDocumentKeydown)
})

async function togglePopover(): Promise<void> {
  if (popoverOpen.value) {
    popoverOpen.value = false
    return
  }
  targetUrl.value = previewStore.lastTargetUrl(props.task.projectId)
  popoverOpen.value = true
  await nextTick()
  inputEl.value?.focus()
  inputEl.value?.select()
}

async function startAndOpen(): Promise<void> {
  if (starting.value) return
  starting.value = true
  try {
    const session = await previewStore.start(props.task.id, props.task.projectId, targetUrl.value)
    popoverOpen.value = false
    window.open(session.proxyUrl, '_blank', 'noopener,noreferrer')
  } catch (failure) {
    toast.notifyError(failure)
  } finally {
    starting.value = false
  }
}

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
  <div v-if="visible" ref="rootEl" class="relative inline-flex shrink-0 items-center gap-1" data-testid="task-preview-control">
    <template v-if="preview">
      <a
        :href="preview.proxyUrl"
        target="_blank"
        rel="noopener noreferrer"
        class="focus-ring key-quiet inline-flex h-7 shrink-0 items-center gap-1.5 rounded-key px-2.5 text-small font-medium"
        :title="`Open live preview (${preview.targetUrl})`"
        data-testid="open-preview-link"
      >
        <span class="size-1.5 shrink-0 rounded-full bg-safe" aria-hidden="true" />
        <span>Open preview</span>
        <span
          v-if="preview.commentsSent > 0"
          class="inline-flex min-w-4 items-center justify-center rounded-full bg-surface-raised px-1.5 font-mono text-[11px] leading-4 text-text-muted"
          data-testid="preview-comment-count"
        >
          {{ preview.commentsSent }}
        </span>
        <svg class="size-3 shrink-0 opacity-70" viewBox="0 0 12 12" fill="none" aria-hidden="true">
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
        aria-label="Stop live preview"
        title="Stop live preview"
        data-testid="stop-preview-button"
        @click="stop"
      >
        Stop
      </button>
    </template>

    <template v-else>
      <button
        type="button"
        class="focus-ring key-quiet inline-flex h-7 shrink-0 items-center gap-1.5 rounded-key px-2.5 text-small font-medium"
        :aria-expanded="popoverOpen"
        aria-haspopup="dialog"
        data-testid="start-preview-trigger"
        @click="togglePopover"
      >
        <svg class="size-3.5 shrink-0" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <rect x="1.75" y="2.75" width="12.5" height="10.5" rx="1.75" stroke="currentColor" stroke-width="1.3" />
          <path d="M1.75 5.75h12.5" stroke="currentColor" stroke-width="1.2" />
          <circle cx="4" cy="4.25" r="0.6" fill="currentColor" />
          <circle cx="5.9" cy="4.25" r="0.6" fill="currentColor" />
        </svg>
        <span>Live preview</span>
      </button>

      <form
        v-if="popoverOpen"
        class="rise absolute right-0 top-full z-(--z-toast) mt-2 w-[300px] rounded-card border border-border-strong bg-surface-raised p-3 shadow-modal"
        role="dialog"
        aria-label="Start live preview"
        data-testid="start-preview-popover"
        @submit.prevent="startAndOpen"
      >
        <label class="block text-caption font-medium text-text-muted" for="preview-target-url">
          Local dev server URL
        </label>
        <input
          id="preview-target-url"
          ref="inputEl"
          v-model="targetUrl"
          type="url"
          required
          spellcheck="false"
          autocomplete="off"
          placeholder="http://localhost:5173"
          class="field mt-1.5 h-8 w-full rounded-control px-2.5 font-mono text-caption text-text"
          data-testid="start-preview-url-input"
        />
        <div class="mt-2.5 flex items-center justify-end gap-2">
          <AppButton size="sm" variant="ghost" type="button" @click="popoverOpen = false">Cancel</AppButton>
          <AppButton
            size="sm"
            variant="primary"
            type="submit"
            :disabled="starting"
            data-testid="start-preview-submit"
          >
            {{ starting ? 'Starting…' : 'Start & open' }}
          </AppButton>
        </div>
      </form>
    </template>
  </div>
</template>
