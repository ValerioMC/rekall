<script setup lang="ts">
/** A step an explanation names, `#n`: a key that plays it, or a quiet label when it is on a sheet not open. */
defineProps<{ reference: string; playable: boolean; failure?: boolean }>()

const emit = defineEmits<{ play: [] }>()
</script>

<template>
  <button v-if="playable" type="button" class="step-chip focus-ring" :class="{ 'is-failure': failure }" :title="`Play step ${reference}`" data-testid="step-chip" @click.stop="emit('play')">{{ reference }}</button>
  <span v-else class="step-chip is-elsewhere" :title="`Step ${reference} is on another sheet`" data-testid="step-chip">{{ reference }}</span>
</template>

<style scoped>
.step-chip {
  display: inline-flex;
  align-items: center;
  height: 18px;
  padding: 0 6px;
  border: 1px solid var(--color-border-strong);
  border-radius: 9999px;
  font-family: var(--font-mono);
  font-size: var(--text-micro);
  font-weight: 500;
  white-space: nowrap;
  color: var(--color-text-muted);
  transition:
    border-color var(--motion-quick) ease,
    color var(--motion-quick) ease;
}

button.step-chip:hover {
  border-color: var(--color-accent);
  color: var(--color-accent-strong);
}

.step-chip.is-failure {
  color: var(--color-danger);
}

.step-chip.is-elsewhere {
  border-style: dashed;
  color: var(--color-text-subtle);
}
</style>
