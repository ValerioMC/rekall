<script setup lang="ts">
import type { VoiceLevel } from '@/features/voice/model/voice'

/** The three bars that say what the microphone is doing. They animate a state, not the sound. */
defineProps<{ level: VoiceLevel }>()
</script>

<template>
  <span class="dictation-eq" :class="`dictation-eq--${level}`" aria-hidden="true">
    <span class="dictation-eq-bar" />
    <span class="dictation-eq-bar" />
    <span class="dictation-eq-bar" />
  </span>
</template>

<style scoped>
.dictation-eq {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  height: 0.75rem;
  flex-shrink: 0;
}

.dictation-eq-bar {
  width: 2px;
  height: 0.75rem;
  border-radius: 9999px;
  background: var(--color-session-strong);
  transform-origin: center;
  transform: scaleY(0.28);
  transition:
    background-color var(--motion-quick) var(--ease-move),
    opacity var(--motion-quick) var(--ease-move),
    transform var(--motion-quick) var(--ease-enter);
}

.dictation-eq--live .dictation-eq-bar:nth-child(1) {
  animation: dictation-eq-wave var(--motion-spin) var(--ease-move) infinite alternate;
}

.dictation-eq--live .dictation-eq-bar:nth-child(2) {
  animation: dictation-eq-wave-tall var(--motion-spin) var(--ease-move) 160ms infinite alternate;
}

.dictation-eq--live .dictation-eq-bar:nth-child(3) {
  animation: dictation-eq-wave var(--motion-spin) var(--ease-move) 320ms infinite alternate;
}

.dictation-eq--starting .dictation-eq-bar {
  animation: dictation-eq-wait var(--motion-loop) var(--ease-move) infinite alternate;
}

.dictation-eq--starting .dictation-eq-bar:nth-child(2) {
  animation-delay: 180ms;
}

.dictation-eq--starting .dictation-eq-bar:nth-child(3) {
  animation-delay: 360ms;
}

.dictation-eq--resting .dictation-eq-bar {
  opacity: 0.35;
}

.dictation-eq--warn .dictation-eq-bar {
  animation: none;
  background: var(--color-warn);
  transform: scaleY(0.24);
}

.dictation-eq--settling .dictation-eq-bar {
  animation: none;
  opacity: 0.65;
  transform: scaleY(0.22);
}
</style>
