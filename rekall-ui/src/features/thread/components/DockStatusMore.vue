<script setup lang="ts">
/** The count of live sessions the bar does not show; it opens the list of every session. */
defineProps<{ others: number; open: boolean; controls: string }>()

const emit = defineEmits<{ press: [fromKeyboard: boolean] }>()
</script>

<template>
  <button
    type="button"
    class="dock-segment dock-segment-neutral shrink-0 font-mono text-caption text-text-muted"
    :aria-expanded="open"
    :aria-controls="controls"
    :aria-label="`All sessions, ${others} more`"
    data-testid="dock-status-more"
    @click="emit('press', $event.detail === 0)"
  >
    <span data-testid="dock-status-others">+{{ others }}</span>
  </button>
</template>
