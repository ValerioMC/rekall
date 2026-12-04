<script setup lang="ts">
import { ref } from 'vue'
import CloseGlyph from '@/components/ui/CloseGlyph.vue'

/*
 * The close key in the corner of a dialog, sheet or panel header: the one every non-alert dialog
 * carries. An alertdialog has its own explicit choices and no cross.
 */
withDefaults(defineProps<{ label?: string; disabled?: boolean }>(), { label: 'Close', disabled: false })

const emit = defineEmits<{ click: [] }>()

const button = ref<HTMLButtonElement | null>(null)

defineExpose({ focus: () => button.value?.focus() })
</script>

<template>
  <button
    ref="button"
    type="button"
    class="focus-ring grid size-7 shrink-0 place-items-center rounded-control text-text-subtle transition-colors duration-(--motion-quick) hover:bg-surface-raised hover:text-text disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-text-subtle"
    :aria-label="label"
    :disabled="disabled"
    @click="emit('click')"
  >
    <CloseGlyph />
  </button>
</template>
