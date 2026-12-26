<script setup lang="ts">
import { nextTick, ref, useId, watch } from 'vue'
import { motionIsReduced } from '@/common/config/motion'
import { SENDING_PAUSES, type SendingPause } from '@/features/voice/model/speech'

const VOICE_BARS = [0.35, 0.7, 0.45, 1, 0.6, 0.85, 0.4, 0.65, 0.25]

const props = defineProps<{ disabled?: boolean }>()
const pause = defineModel<SendingPause>({ required: true })

const group = useId()
const stops = ref<HTMLInputElement[]>([])
const plays = ref(0)
const isPlaying = ref(false)

function inWords(seconds: SendingPause): string {
  return seconds === '1' ? '1 second' : `${seconds} seconds`
}

async function pick(picked: SendingPause): Promise<void> {
  pause.value = picked
  await nextTick()
  if (pause.value === picked) play()
  else checkTheSavedOne()
}

function play(): void {
  if (motionIsReduced()) return
  plays.value += 1
  isPlaying.value = true
}

function checkTheSavedOne(): void {
  for (const stop of stops.value) stop.checked = stop.value === pause.value
}

function rest(): void {
  isPlaying.value = false
}

watch(() => props.disabled, rest)
</script>

<template>
  <fieldset class="pause" :class="{ 'is-playing': isPlaying }" :style="{ '--chosen': pause }" :disabled="disabled" data-testid="pause-ruler">
    <legend class="sr-only">Pause before sending</legend>
    <span class="pause-voice" aria-hidden="true">
      <i v-for="(height, index) in VOICE_BARS" :key="index" :style="{ '--h': height }" />
    </span>
    <span class="pause-line" aria-hidden="true" />
    <span class="pause-chosen" aria-hidden="true" />
    <span v-if="isPlaying" :key="plays" class="pause-run" aria-hidden="true" data-testid="pause-run" />
    <label
      v-for="seconds in SENDING_PAUSES"
      :key="seconds"
      class="pause-stop"
      :class="{ 'is-chosen': pause === seconds }"
      :style="{ '--at': seconds }"
    >
      <input
        ref="stops"
        type="radio"
        :name="group"
        :value="seconds"
        :checked="pause === seconds"
        :aria-label="inWords(seconds)"
        @change="pick(seconds)"
      />
      <span class="pause-key" @animationend="rest">
        <svg
          v-if="pause === seconds"
          class="size-3.5"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          stroke-width="1.4"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M12.6 3.8v3.3a1.7 1.7 0 0 1-1.7 1.7H3.8M6.5 6 3.6 8.8l2.9 2.8" />
        </svg>
      </span>
      <span class="pause-amount">{{ seconds }} s</span>
    </label>
  </fieldset>
</template>

<style scoped>
.pause {
  --voice: 2.75rem;
  --unit: min(5rem, (100cqi - 2.5rem - var(--voice) - 1.25rem) / 5);
  position: relative;
  width: calc(var(--voice) + 5 * var(--unit) + 1.25rem);
  height: 3.125rem;
  min-inline-size: 0;
}

.pause-voice {
  position: absolute;
  top: 0;
  left: 0;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 2px;
  width: var(--voice);
  height: 1.75rem;
  padding-right: 3px;
}

.pause-voice i {
  width: 2px;
  height: calc(var(--h) * 1.25rem);
  border-radius: 9999px;
  background: var(--color-session-strong);
  transition: background-color var(--motion-quick) ease;
}

.pause-line,
.pause-chosen,
.pause-run {
  position: absolute;
  left: var(--voice);
  transform-origin: 0 50%;
}

.pause-line {
  top: calc(0.875rem - 0.5px);
  width: calc(5 * var(--unit));
  height: 1px;
  background: var(--color-border-strong);
}

.pause-chosen {
  top: calc(0.875rem - 1px);
  width: calc(5 * var(--unit));
  height: 2px;
  background: var(--color-text-subtle);
  transform: scaleX(calc(var(--chosen) / 5));
  transition: transform var(--motion-move) var(--ease-enter);
}

.pause-run {
  top: calc(0.875rem - 1px);
  width: calc(var(--chosen) * var(--unit));
  height: 2px;
  background: var(--color-accent);
  animation:
    pause-run calc(var(--chosen) * 1s) linear both,
    pause-leave var(--motion-slow) ease calc(var(--chosen) * 1s + 200ms) forwards;
}

.pause-stop {
  position: absolute;
  top: 0;
  left: calc(var(--voice) + var(--at) * var(--unit) - 1.25rem);
  display: grid;
  grid-template-rows: 1.75rem 1fr;
  justify-items: center;
  align-items: center;
  width: 2.5rem;
  height: 3.125rem;
  cursor: pointer;
}

.pause-stop input {
  position: absolute;
  inset: 0;
  opacity: 0;
  cursor: inherit;
}

.pause-key {
  display: grid;
  place-items: center;
  width: 1px;
  height: 0.5rem;
  background: var(--color-border-field);
}

.pause-amount {
  color: var(--color-text-subtle);
  font-size: var(--text-caption);
  font-variant-numeric: tabular-nums;
}

.pause-stop:hover .pause-key {
  background: var(--color-text-muted);
}

.pause-stop:hover .pause-amount {
  color: var(--color-text);
}

.pause-stop.is-chosen .pause-key {
  position: relative;
  width: 1.75rem;
  height: 1.375rem;
  border-radius: var(--radius-key);
  color: var(--color-text);
  background: var(--color-surface-raised);
  box-shadow: inset 0 0 0 1px var(--color-border-strong), var(--shadow-key);
}

.pause-stop.is-chosen .pause-amount {
  color: var(--color-text);
  font-weight: 500;
}

.pause-stop input:focus-visible + .pause-key {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}

.is-playing .is-chosen .pause-key {
  animation: pause-press 520ms ease calc(var(--chosen) * 1s);
}

.pause:disabled .pause-stop {
  cursor: not-allowed;
}

.pause:disabled :is(.pause-voice i, .pause-chosen, .pause-stop:not(.is-chosen) .pause-key) {
  background: var(--color-border-field);
}

.pause:disabled .pause-stop .pause-amount {
  color: var(--color-text-subtle);
}

.pause:disabled .is-chosen .pause-key {
  color: var(--color-text-subtle);
  background: var(--color-surface);
  box-shadow: inset 0 0 0 1px var(--color-border);
}

@keyframes pause-run {
  from {
    transform: scaleX(0);
  }
}

@keyframes pause-leave {
  to {
    opacity: 0;
  }
}

@keyframes pause-press {
  0%,
  45% {
    color: var(--color-accent-ink);
    background: var(--color-accent);
    box-shadow: inset 0 0 0 1px var(--color-accent-shade);
    transform: translateY(1px);
  }
}
</style>
