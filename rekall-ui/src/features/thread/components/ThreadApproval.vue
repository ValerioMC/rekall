<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import ToolInputView from '@/features/chat/components/ToolInputView.vue'
import { describePermission } from '@/features/chat/lib/describe-permission'
import type { PendingPermission } from '@/features/chat/model/timeline'
import type { SessionProvider } from '@/features/claude/model/session-provider'
import ThreadGlyph from './ThreadGlyph.vue'

/**
 * A command the session asked to run, above the field it pauses. Allow is the one amber key. Focus
 * lands on the card, not a key, so Enter cannot answer by accident; Y and N answer while it holds focus.
 */
const props = withDefaults(
  defineProps<{
    request: PendingPermission
    provider: SessionProvider
    busy: boolean
    decision?: 'allow' | 'deny' | null
    error: string | null
    /** The peek's card: the command shows four lines, not twelve. */
    compact?: boolean
    /** False where the person is busy elsewhere on the page: the card then waits to be reached. */
    takeFocus?: boolean
  }>(),
  { decision: null, compact: false, takeFocus: true }
)

const emit = defineEmits<{ allow: []; deny: [] }>()

const INPUT_LINE_LIMIT = 12
const COMPACT_INPUT_LINE_LIMIT = 4

const card = ref<HTMLElement | null>(null)
const sentence = computed(() => describePermission(props.request.input, props.provider))
const lineLimit = computed(() => (props.compact ? COMPACT_INPUT_LINE_LIMIT : INPUT_LINE_LIMIT))

function onKeydown(event: KeyboardEvent): void {
  if (props.busy || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return
  const key = event.key.toLowerCase()
  if (key !== 'y' && key !== 'n') return
  event.preventDefault()
  if (key === 'y') emit('allow')
  else emit('deny')
}

onMounted(() => {
  if (props.takeFocus) card.value?.focus()
})
</script>

<template>
  <div
    ref="card"
    class="focus-ring grid gap-2.5 rounded-card border border-border-strong bg-surface-raised px-3.5 py-3 shadow-lift"
    role="group"
    aria-label="Approval asked"
    tabindex="-1"
    data-testid="thread-approval"
    @keydown="onKeydown"
  >
    <p class="flex items-center gap-2 font-medium text-text" aria-live="assertive" data-testid="thread-approval-sentence">
      <span class="text-session"><ThreadGlyph name="shield" /></span>
      {{ sentence }}
    </p>
    <div class="flex min-w-0 flex-col gap-2 overflow-auto overscroll-contain" :class="compact ? 'max-h-[min(24vh,10rem)]' : 'max-h-[min(34vh,18rem)]'" tabindex="0" aria-label="Request details">
      <ToolInputView :input="request.input" :line-limit="lineLimit" />
    </div>
    <p v-if="error" class="text-caption text-danger" role="alert" data-testid="thread-approval-error">{{ error }}</p>
    <div class="flex flex-wrap gap-2">
      <AppButton variant="primary" :loading="busy && decision !== 'deny'" :disabled="busy" aria-keyshortcuts="Y" data-testid="thread-allow" @click="emit('allow')">
        Allow <kbd class="text-micro">Y</kbd>
      </AppButton>
      <AppButton variant="quiet" :loading="busy && decision === 'deny'" :disabled="busy" aria-keyshortcuts="N" data-testid="thread-deny" @click="emit('deny')">
        Deny <kbd class="text-micro">N</kbd>
      </AppButton>
    </div>
  </div>
</template>
