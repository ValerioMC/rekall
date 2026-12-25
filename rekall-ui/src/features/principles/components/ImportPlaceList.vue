<script setup lang="ts">
import { ref } from 'vue'
import { AsyncMarkdownEditor as AppMarkdownEditor } from '@/components/ui/AsyncMarkdownEditor'
import type { ImportPlace } from '@/features/principles/lib/principle-import'
import { countWords, stateWords, useWords } from '@/features/principles/lib/principle-import-copy'

defineProps<{ places: readonly ImportPlace[]; projectTitle: string }>()

const opened = ref<ReadonlySet<string>>(new Set())

function keyOf(place: ImportPlace, index: number): string {
  return `${place.key}#${index}`
}

function onToggle(key: string, event: Event): void {
  if (event.target instanceof HTMLDetailsElement && event.target.open) opened.value = new Set([...opened.value, key])
}
</script>

<template>
  <div class="places">
    <details v-for="place in places" :key="place.key" class="place" :data-testid="`import-place-${place.key}`">
      <summary class="place-row focus-ring-inset">
        <svg class="chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
        <strong>{{ place.name }}</strong>
        <span v-if="place.isNew" class="new-place">new {{ place.kind }}</span>
        <span class="use">{{ useWords(place, projectTitle) }}</span>
        <span class="counts">{{ countWords(place.principles) }}</span>
      </summary>
      <ul>
        <li v-for="(entry, index) in place.principles" :key="entry.title">
          <details @toggle="onToggle(keyOf(place, index), $event)">
            <summary class="principle-row focus-ring-inset" :class="entry.state === 'SAME' && 'same'">
              <svg class="chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
              <span class="title">{{ entry.title }}</span>
              <span class="topic">{{ entry.topic }}</span>
              <span class="state">{{ stateWords(entry) }}</span>
            </summary>
            <div class="full">
              <p v-if="entry.bodyMarkdown.trim() === ''" class="text-text-subtle">No text. The title is the whole rule.</p>
              <AppMarkdownEditor v-else-if="opened.has(keyOf(place, index))" :model-value="entry.bodyMarkdown" readonly bare />
            </div>
          </details>
        </li>
      </ul>
    </details>
  </div>
</template>

<style scoped>
.places {
  overflow: hidden;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-control);
}

.place + .place {
  border-top: 1px solid var(--color-border);
}

summary {
  list-style: none;
}

summary::-webkit-details-marker {
  display: none;
}

.chevron {
  flex: none;
  width: 14px;
  height: 14px;
  fill: none;
  stroke: var(--color-text-subtle);
  stroke-width: 1.7;
  stroke-linecap: round;
  stroke-linejoin: round;
  transition: transform var(--motion-quick) var(--ease-enter);
}

details[open] > summary > .chevron {
  transform: rotate(90deg);
}

.place-row {
  display: flex;
  align-items: center;
  gap: 9px;
  min-height: 38px;
  padding: 6px 14px 6px 10px;
}

:is(.place-row, .principle-row):hover {
  background: var(--color-surface-raised);
}

.place-row strong {
  color: var(--color-text);
  font-weight: 600;
}

.new-place {
  padding: 0 7px;
  border: 1px solid var(--color-border-strong);
  border-radius: 9999px;
  color: var(--color-text);
  font-size: var(--text-micro);
  white-space: nowrap;
}

.use {
  color: var(--color-text-subtle);
  font-size: var(--text-small);
}

.counts {
  margin-left: auto;
  font-size: var(--text-small);
  font-variant-numeric: tabular-nums;
  text-align: right;
}

.place ul {
  border-top: 1px solid var(--color-border);
  background: var(--color-canvas);
}

.place[open] > ul,
li details[open] > .full {
  animation: drawer var(--motion-move) var(--ease-enter);
}

li + li {
  border-top: 1px solid var(--color-border);
}

.principle-row {
  display: grid;
  grid-template-columns: 14px minmax(0, 1fr) 84px 112px;
  align-items: center;
  gap: 9px;
  padding: 6px 14px 6px 24px;
  font-size: var(--text-small);
}

.title {
  color: var(--color-text);
}

.topic {
  overflow-wrap: anywhere;
  color: var(--color-text-subtle);
}

.state {
  text-align: right;
}

.same :is(.title, .state) {
  color: var(--color-text-subtle);
}

.full {
  max-width: 78ch;
  padding: 2px 24px 12px 47px;
  font-size: var(--text-small);
}

@container transfer (width < 37.5rem) {
  .use,
  .topic {
    display: none;
  }

  .principle-row {
    grid-template-columns: 14px minmax(0, 1fr) auto;
    padding-left: 14px;
  }

  .full {
    padding-left: 37px;
  }
}
</style>
