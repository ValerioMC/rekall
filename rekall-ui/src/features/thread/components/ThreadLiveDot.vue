<script setup lang="ts">
/** A session that is alive: it breathes on the loop tempo and rests solid under Reduced motion. */
</script>

<template>
  <span class="thread-live-dot size-2 shrink-0 rounded-full bg-session" aria-hidden="true" data-testid="thread-live-dot" />
</template>

<style scoped>
.thread-live-dot {
  animation: thread-live-breathe var(--motion-loop) ease-in-out infinite;
}

@keyframes thread-live-breathe {
  50% {
    opacity: 0.35;
  }
}

:root[data-motion='reduced'] .thread-live-dot {
  animation: none;
}
</style>
