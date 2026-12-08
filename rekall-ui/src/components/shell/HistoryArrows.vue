<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { useNavigationHistory } from '@/composables/useNavigationHistory'
import { useModalGate } from '@/composables/useModalGate'
import {
  historyDirectionOf,
  historyShortcutLabel,
  opensTrail,
  runsOnMac,
  trailShortcutLabel,
  type HistoryDirection
} from '@/common/shell/history-shortcut'
import { trailKeyLabel } from '@/common/shell/history-trail-view'
import HistoryTrail from '@/components/shell/HistoryTrail.vue'

/**
 * Back and forward through the screens the reader has visited, as one rocker beside the
 * wordmark, with the trail key between the arrows. Below 13rem of the header's cell the arrows
 * fold into the trail key, the last part of the cell to go.
 */
const { canGoBack, canGoForward, entries, goBack, goForward, goTo } = useNavigationHistory()
const { isModalOpen } = useModalGate()
const nudged = ref<HistoryDirection | null>(null)
const trailOpen = ref(false)
const rocker = ref<HTMLElement | null>(null)
const trailKey = ref<HTMLButtonElement | null>(null)
const mac = runsOnMac(navigator.platform)

function travel(direction: HistoryDirection): void {
  nudged.value = null
  requestAnimationFrame(() => (nudged.value = direction))
  if (direction === 'back') goBack()
  else goForward()
}

function closeTrail(): void {
  trailOpen.value = false
  trailKey.value?.focus()
}

function jump(position: number): void {
  closeTrail()
  goTo(position)
}

function travelFromTrail(direction: HistoryDirection): void {
  closeTrail()
  travel(direction)
}

// Also fires while typing: the chord has no text-editing meaning. A modal owns the keyboard.
function onKeydown(event: KeyboardEvent): void {
  if (isModalOpen.value > 0) return
  if (opensTrail(event, mac)) {
    event.preventDefault()
    trailOpen.value = true
    return
  }
  const direction = historyDirectionOf(event, mac)
  if (!direction) return
  event.preventDefault()
  travel(direction)
}

function onPointerDown(event: PointerEvent): void {
  if (event.target instanceof Node && !rocker.value?.contains(event.target)) trailOpen.value = false
}

watch(trailOpen, (open) => {
  if (open) window.addEventListener('pointerdown', onPointerDown, true)
  else window.removeEventListener('pointerdown', onPointerDown, true)
})

onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
  window.removeEventListener('pointerdown', onPointerDown, true)
})
</script>

<template>
  <div
    ref="rocker"
    class="rocker relative flex h-8 shrink-0 items-center rounded-card border border-border bg-canvas px-1"
    role="group"
    aria-label="History"
  >
    <span class="hidden items-center @min-[13rem]:flex">
      <button
        type="button"
        class="rocker-key focus-ring"
        :disabled="!canGoBack"
        :title="`Back (${historyShortcutLabel('back', mac)})`"
        aria-label="Back"
        data-testid="history-back"
        @click="travel('back')"
      >
        <svg
          class="size-3"
          :class="nudged === 'back' && 'nudge-back'"
          viewBox="0 0 12 12"
          fill="none"
          aria-hidden="true"
          @animationend="nudged = null"
        >
          <path d="M7.4 2.6 4 6l3.4 3.4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </button>
      <span class="h-3 w-px bg-border" aria-hidden="true" />
    </span>
    <button
      ref="trailKey"
      type="button"
      class="rocker-key trail-key focus-ring"
      :title="`History (${trailShortcutLabel(mac)})`"
      :aria-label="trailKeyLabel(entries)"
      aria-haspopup="menu"
      :aria-expanded="trailOpen"
      data-testid="history-trail-key"
      @click="trailOpen = !trailOpen"
    >
      <svg class="size-3.5" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M2.9 8a5.1 5.1 0 1 0 1.6-3.7" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
        <path d="M2.6 2.4v2.8h2.8" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
        <path d="M8 5.3V8l1.9 1.2" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </button>
    <span class="hidden items-center @min-[13rem]:flex">
      <span class="h-3 w-px bg-border" aria-hidden="true" />
      <button
        type="button"
        class="rocker-key focus-ring"
        :disabled="!canGoForward"
        :title="`Forward (${historyShortcutLabel('forward', mac)})`"
        aria-label="Forward"
        data-testid="history-forward"
        @click="travel('forward')"
      >
        <svg
          class="size-3"
          :class="nudged === 'forward' && 'nudge-forward'"
          viewBox="0 0 12 12"
          fill="none"
          aria-hidden="true"
          @animationend="nudged = null"
        >
          <path d="M4.6 2.6 8 6 4.6 9.4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </button>
    </span>
    <Transition name="popover" @before-leave="(element) => element.setAttribute('inert', '')">
      <HistoryTrail
        v-if="trailOpen"
        :places="entries"
        :can-go-back="canGoBack"
        :can-go-forward="canGoForward"
        @jump="jump"
        @travel="travelFromTrail"
        @close="closeTrail"
      />
    </Transition>
  </div>
</template>

<style scoped>
.rocker-key {
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: 5px;
  color: var(--color-text-muted);
  transition:
    background-color var(--motion-quick) ease,
    color var(--motion-quick) ease;
}

.rocker-key.trail-key {
  width: 28px;
}

.rocker-key:hover:not(:disabled),
.rocker-key[aria-expanded='true'] {
  background: var(--color-surface-raised);
  color: var(--color-text);
}

.rocker-key:active:not(:disabled) {
  background: color-mix(in srgb, var(--color-surface-raised) 70%, var(--color-canvas));
}

.rocker-key:disabled {
  color: var(--color-text-subtle);
  opacity: 0.35;
  cursor: default;
}

.nudge-back {
  animation: rocker-nudge-back var(--motion-move) var(--ease-enter);
}

.nudge-forward {
  animation: rocker-nudge-forward var(--motion-move) var(--ease-enter);
}

@keyframes rocker-nudge-back {
  40% {
    transform: translateX(-2.5px);
  }
}

@keyframes rocker-nudge-forward {
  40% {
    transform: translateX(2.5px);
  }
}
</style>
