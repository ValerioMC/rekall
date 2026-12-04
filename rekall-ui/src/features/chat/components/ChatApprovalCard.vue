<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import ToolInputView from './ToolInputView.vue'
import { describePermission } from '@/features/chat/lib/describe-permission'
import type { SessionProvider } from '@/features/claude/model/session-provider'
import type { PendingPermission } from '@/features/chat/model/timeline'

/**
 * A tool call waiting for the person's answer. It never answers, expires or dismisses itself:
 * only the resolution event removes it. Focus lands on the card, not on a key, so Enter cannot
 * answer by accident; Y and N answer while focus is inside it.
 */
const props = withDefaults(
  defineProps<{
    request: PendingPermission
    busy: boolean
    decision?: 'allow' | 'deny' | null
    error: string | null
    provider?: SessionProvider
  }>(),
  { decision: null, provider: undefined }
)

const emit = defineEmits<{ allow: []; deny: [] }>()

const INPUT_LINE_LIMIT = 12

const card = ref<HTMLElement | null>(null)
const sentence = computed(() => describePermission(props.request.input, props.provider))

function onKeydown(event: KeyboardEvent): void {
  if (props.busy || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return
  const key = event.key.toLowerCase()
  if (key !== 'y' && key !== 'n') return
  event.preventDefault()
  if (key === 'y') emit('allow')
  else emit('deny')
}

function focus(): void {
  card.value?.focus()
}

onMounted(focus)

defineExpose({ focus })
</script>

<template>
  <div
    ref="card"
    class="focus-ring flex flex-col gap-2.5 rounded-card border border-warn/50 bg-warn-soft px-3.5 pt-3 pb-3.5"
    role="group"
    aria-label="Permission needed"
    tabindex="-1"
    data-testid="chat-approval"
    @keydown="onKeydown"
  >
    <h3 class="text-small font-semibold text-warn">Permission needed</h3>

    <div class="flex max-h-[min(34vh,18rem)] min-w-0 flex-col gap-2 overflow-auto overscroll-contain pr-2" tabindex="0" aria-label="Tool request details">
      <p class="text-body font-medium text-text [overflow-wrap:anywhere]" aria-live="assertive" data-testid="chat-approval-sentence">{{ sentence }}</p>
      <ToolInputView :input="request.input" :line-limit="INPUT_LINE_LIMIT" />
    </div>

    <p v-if="error" class="text-caption text-danger" role="alert" data-testid="chat-approval-error">{{ error }}</p>

    <div class="flex flex-wrap gap-2 max-[420px]:flex-col">
      <AppButton
        variant="primary"
        :loading="busy && decision !== 'deny'"
        :disabled="busy"
        aria-keyshortcuts="Y"
        data-testid="chat-allow"
        @click="emit('allow')"
      >
        Allow <kbd class="text-micro">Y</kbd>
      </AppButton>
      <AppButton
        variant="danger"
        :loading="busy && decision === 'deny'"
        :disabled="busy"
        aria-keyshortcuts="N"
        data-testid="chat-deny"
        @click="emit('deny')"
      >
        Deny <kbd class="text-micro">N</kbd>
      </AppButton>
    </div>
  </div>
</template>
