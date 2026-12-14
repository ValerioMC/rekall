<script setup lang="ts">
import { nextTick, ref, useId } from 'vue'
import ProseRuns from './ProseRuns.vue'
import type { Term } from '@/features/diagram/model/diagram'

/** The first use of a term in the article: dotted, and defined in a tip on hover or focus. */
const props = defineProps<{ term: Term; text: string; code: boolean }>()

/** The gap between the word and its tip, and the tip's distance from the window edge. */
const GAP = 6
const EDGE = 8

const id = useId()
const anchor = ref<HTMLElement | null>(null)
const tip = ref<HTMLElement | null>(null)
const open = ref(false)
const place = ref({ left: 0, top: 0 })

async function show(): Promise<void> {
  open.value = true
  await nextTick()
  placeTip()
}

function placeTip(): void {
  if (!anchor.value || !tip.value) return
  const word = anchor.value.getBoundingClientRect()
  const { offsetWidth: width, offsetHeight: height } = tip.value
  const below = word.bottom + GAP + height + EDGE <= window.innerHeight
  place.value = {
    left: Math.max(EDGE, Math.min(window.innerWidth - width - EDGE, word.left)),
    top: below ? word.bottom + GAP : word.top - height - GAP
  }
}

function hide(): void {
  open.value = false
}

function dismiss(event: KeyboardEvent): void {
  if (!open.value) return
  event.stopPropagation()
  hide()
}
</script>

<template>
  <button
    ref="anchor"
    type="button"
    class="term focus-ring"
    :class="{ 'is-code': code }"
    :aria-describedby="open ? id : undefined"
    data-testid="glossary-term"
    @mouseenter="show"
    @mouseleave="hide"
    @focus="show"
    @blur="hide"
    @keydown.esc="dismiss"
  >{{ text }}</button>
  <Teleport to="body">
    <div v-if="open" :id="id" ref="tip" role="tooltip" class="term-tip" :style="{ left: `${place.left}px`, top: `${place.top}px` }" data-testid="glossary-tip">
      <b>{{ props.term.term }}</b>
      <span v-if="props.term.aliases.length > 0" class="term-aliases">also {{ props.term.aliases.join(', ') }}</span>
      <ProseRuns :text="props.term.definition" />
    </div>
  </Teleport>
</template>

<style scoped>
.term {
  display: inline;
  padding: 0;
  font: inherit;
  color: inherit;
  text-decoration: underline dotted color-mix(in srgb, var(--color-session) 80%, transparent);
  text-decoration-thickness: 1.5px;
  text-underline-offset: 3px;
  cursor: help;
}

.term.is-code {
  padding: 0 3px;
  border-radius: var(--radius-key);
  background: var(--color-surface-raised);
  font-family: var(--font-mono);
  font-size: 0.92em;
  color: var(--color-text);
}

.term-tip {
  position: fixed;
  z-index: 60;
  display: grid;
  gap: 2px;
  max-width: 300px;
  padding: 8px 10px;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-control);
  background: var(--color-surface-raised);
  box-shadow: var(--shadow-lift);
  font-size: var(--text-caption);
  line-height: 1.5;
  color: var(--color-text-muted);
  pointer-events: none;
}

.term-tip b {
  font-family: var(--font-mono);
  font-size: var(--text-small);
  font-weight: 500;
  color: var(--color-text);
}

.term-aliases {
  color: var(--color-text-subtle);
}
</style>
