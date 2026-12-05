<script setup lang="ts">
import type { LoopRegion } from '@/features/flow/lib/loop-regions'

/**
 * The plate behind a loop: a dashed outline round the steps the work went back between, counting
 * the returns. It carries no control, so a press on it pans the canvas like any empty place.
 */
defineProps<{
  region: LoopRegion
  /** A departure lit from the plan bar does not touch this loop. */
  quiet: boolean
}>()
</script>

<template>
  <div
    class="flow-loop pointer-events-none absolute"
    :class="quiet && 'flow-loop-quiet'"
    :style="{
      left: `${region.box.x}px`,
      top: `${region.box.y}px`,
      width: `${region.box.width}px`,
      height: `${region.box.height}px`
    }"
    role="img"
    :aria-label="`The work went back ${region.laps} ${region.laps === 1 ? 'time' : 'times'} between these steps`"
    data-testid="flow-loop"
  >
    <span class="flow-loop-caption" data-testid="flow-loop-caption">
      <svg viewBox="0 0 12 12" class="size-3 shrink-0" aria-hidden="true">
        <path
          d="M2.2 6.2A3.8 3.8 0 1 0 4 2.9M2 1.6v2.2h2.2"
          fill="none"
          stroke="currentColor"
          stroke-width="1.4"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
      returned
      <b class="font-mono font-semibold tabular-nums">×{{ region.laps }}</b>
    </span>
  </div>
</template>

<style scoped>
.flow-loop {
  z-index: 0;
  border-radius: var(--radius-card);
  border: 1px dashed color-mix(in srgb, var(--color-danger) 45%, transparent);
  background: color-mix(in srgb, var(--color-danger) 5%, transparent);
  transition: opacity var(--motion-quick) ease;
}

.flow-loop-quiet {
  opacity: 0.25;
}

.flow-loop-caption {
  position: absolute;
  top: 5px;
  left: 10px;
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: var(--text-micro);
  line-height: 14px;
  color: var(--color-danger);
}
</style>
