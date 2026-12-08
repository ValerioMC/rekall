<script setup lang="ts">
import { DRIFT_LABEL, type DriftTone } from '@/features/diagram/lib/link-drift'

/** How a diagram's code links stand: drifted in one of three ways, or being reconciled by a session now. */
defineProps<{ tone: DriftTone | null; reconciling?: boolean }>()
</script>

<template>
  <span v-if="reconciling" class="drift-chip is-running" data-testid="drift-chip">
    <span class="drift-dot" aria-hidden="true" />
    Reconciling
  </span>
  <span v-else-if="tone" class="drift-chip" :class="`is-${tone}`" data-testid="drift-chip">
    <span class="drift-dot" aria-hidden="true" />
    {{ DRIFT_LABEL[tone] }}
  </span>
</template>

<style scoped>
.drift-chip {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  gap: 6px;
  height: 20px;
  padding: 0 7px;
  border-radius: var(--radius-key);
  font-size: var(--text-micro);
  font-weight: 500;
  white-space: nowrap;
  color: var(--color-warn);
  background: var(--color-warn-soft);
}

.drift-chip.is-broken {
  color: var(--color-danger);
  background: var(--color-danger-soft);
}

.drift-chip.is-running {
  color: var(--color-session-strong);
  background: color-mix(in srgb, var(--color-session) 14%, transparent);
}

.drift-dot {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: currentColor;
}

.is-running .drift-dot {
  animation: drift-breathe var(--motion-loop) ease-in-out infinite;
}

@keyframes drift-breathe {
  50% {
    opacity: 0.35;
  }
}

:root[data-motion='reduced'] .is-running .drift-dot {
  animation: none;
}
</style>
