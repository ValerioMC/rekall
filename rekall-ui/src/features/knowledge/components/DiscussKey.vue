<script setup lang="ts">
import { computed } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import KnowledgeGlyph from '@/features/knowledge/components/KnowledgeGlyph.vue'

/** Starts a session on the page or proposal beside it, or shows the one already open on it. */
const props = defineProps<{
  open: boolean
  busy: boolean
  /** Why a session cannot start from here; the key says so and stays off. */
  refusal: string | null
  primary?: boolean
}>()

const emit = defineEmits<{ press: [] }>()

const label = computed(() => (props.open ? 'Show discussion' : 'Discuss'))
const hint = computed(
  () =>
    props.refusal ??
    (props.open ? 'Show the open discussion of this page' : 'Talk this page over with a session')
)
</script>

<template>
  <span class="inline-flex shrink-0" :title="hint">
    <AppButton
      :variant="primary ? 'primary' : 'secondary'"
      :disabled="refusal !== null || (busy && !open)"
      :loading="busy && !open"
      data-testid="discuss-key"
      @click="emit('press')"
    >
      <KnowledgeGlyph shape="DISCUSS" class="size-3.5" />
      {{ label }}
    </AppButton>
  </span>
</template>
