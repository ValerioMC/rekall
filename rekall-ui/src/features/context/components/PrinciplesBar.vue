<script setup lang="ts">
import { computed, ref } from 'vue'
import type { BarPiece, LoadSummary } from '@/features/context/lib/principle-breakdown'

const props = defineProps<{ pieces: readonly BarPiece[]; summary: LoadSummary }>()

const hovered = ref<string | null>(null)
const focused = ref<string | null>(null)

const pointed = computed(() => {
  const keys = new Set(props.pieces.map((piece) => piece.key))
  return [hovered.value, focused.value].find((key) => key !== null && keys.has(key)) ?? null
})

function spoken(piece: BarPiece): string {
  return `${piece.name}, ${piece.amount}, ${piece.detail}`
}
</script>

<template>
  <div class="min-w-0">
    <div class="-my-1 flex h-6 gap-0.5" role="group" aria-label="Loaded principles by language">
      <button
        v-for="piece in pieces"
        :key="piece.key"
        type="button"
        class="piece relative flex h-6 min-w-3 items-center focus-visible:outline-none"
        :class="piece.loads ? 'piece-loaded' : 'ml-1 w-7 shrink-0'"
        :style="piece.loads ? { flex: `${piece.characters} 1 0` } : undefined"
        :aria-label="spoken(piece)"
        data-testid="principle-piece"
        @pointerenter="hovered = piece.key"
        @pointerleave="hovered = null"
        @focus="focused = piece.key"
        @blur="focused = null"
      >
        <span class="ink block h-2 w-full rounded-key" />
      </button>
    </div>
    <div class="mt-1 grid min-w-0" aria-hidden="true">
      <div class="readout" :class="{ shown: pointed === null }" :data-shown="pointed === null" data-testid="principle-readout">
        <p class="truncate text-text">{{ summary.title }}</p>
        <p class="truncate text-text-subtle">{{ summary.detail }}</p>
      </div>
      <div
        v-for="piece in pieces"
        :key="piece.key"
        class="readout"
        :class="{ shown: pointed === piece.key }"
        :data-shown="pointed === piece.key"
        data-testid="principle-readout"
      >
        <p class="flex justify-between gap-2 whitespace-nowrap">
          <span class="truncate text-text">{{ piece.name }}</span>
          <span class="font-mono tabular-nums">{{ piece.amount }}</span>
        </p>
        <p class="truncate text-text-subtle">{{ piece.detail }}</p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.piece::before {
  content: '';
  position: absolute;
  inset: calc(var(--spacing) * -0.5) calc(var(--spacing) * -0.25);
}

.ink {
  box-shadow: inset 0 0 0 1px var(--color-border-field);
  transition:
    background-color var(--motion-quick) ease,
    box-shadow var(--motion-quick) ease;
}

.piece-loaded .ink {
  background: var(--color-text-muted);
  box-shadow: none;
}

.piece:not(.piece-loaded):is(:hover, :focus-visible) .ink {
  box-shadow: inset 0 0 0 1px var(--color-text);
}

.piece-loaded:is(:hover, :focus-visible) .ink {
  background: var(--color-text);
}

.piece:focus-visible .ink {
  outline: 2px solid var(--color-accent);
  outline-offset: 1px;
}

.readout {
  grid-area: 1 / 1;
  min-width: 0;
  opacity: 0;
  pointer-events: none;
  transition: opacity var(--motion-quick) ease;
}

.readout.shown {
  opacity: 1;
}
</style>
