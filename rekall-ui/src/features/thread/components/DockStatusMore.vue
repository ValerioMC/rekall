<script setup lang="ts">
/** The count of live sessions the bar does not show; it opens the list of every session. */
const props = defineProps<{ others: number; open: boolean; controls: string; measuring?: boolean }>()

const emit = defineEmits<{ press: [fromKeyboard: boolean] }>()

function testId(name: string): string | undefined {
  return props.measuring ? undefined : name
}
</script>

<template>
  <button
    type="button"
    class="dock-segment dock-segment-neutral shrink-0 font-mono text-caption text-text-muted"
    :aria-expanded="open"
    :aria-controls="controls"
    :aria-label="`All sessions, ${others} more`"
    :data-testid="testId('dock-status-more')"
    @click="emit('press', $event.detail === 0)"
  >
    <span :data-testid="testId('dock-status-others')">+{{ others }}</span>
  </button>
</template>
