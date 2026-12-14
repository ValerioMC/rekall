<script setup lang="ts">
import ProseRuns from './ProseRuns.vue'
import { beatIndexOfReference, namesBeat } from '@/features/diagram/lib/walkthrough/step-reference'
import type { WalkthroughBeat } from '@/features/diagram/lib/walkthrough/walkthrough-beats'
import type { WalkthroughObject } from '@/features/diagram/model/diagram'

/** The values a request makes, as a lineage in the order they appear; a row plays the step that makes it, and a change of runtime is marked between rows. */
const props = defineProps<{
  objects: readonly WalkthroughObject[]
  beats: readonly WalkthroughBeat[]
  sheetIndex: number
  current: WalkthroughBeat | null
}>()

const emit = defineEmits<{ go: [index: number] }>()

function creatingBeat(object: WalkthroughObject): number {
  return object.createdAt === null ? -1 : beatIndexOfReference(props.beats, object.createdAt, props.sheetIndex)
}

function isHere(object: WalkthroughObject): boolean {
  const current = props.current
  return current !== null && object.createdAt !== null && namesBeat(object.createdAt, current, props.sheetIndex)
}

function crossesInto(index: number): string | null {
  const runtime = props.objects[index]!.runtime
  const before = index === 0 ? null : props.objects[index - 1]!.runtime
  return index > 0 && runtime !== null && runtime !== before ? runtime : null
}

function play(object: WalkthroughObject): void {
  const index = creatingBeat(object)
  if (index >= 0) emit('go', index)
}
</script>

<template>
  <ol class="grid" data-testid="walkthrough-objects">
    <li v-for="(object, index) in objects" :key="object.name">
      <p v-if="crossesInto(index)" class="hop"><span aria-hidden="true" class="hop-line" />into {{ crossesInto(index) }}</p>
      <button
        type="button"
        class="object focus-ring"
        :class="{ 'is-here': isHere(object) }"
        :disabled="creatingBeat(object) < 0"
        :aria-current="isHere(object) ? 'step' : undefined"
        data-testid="walkthrough-object"
        @click="play(object)"
      >
        <span class="object-dot" aria-hidden="true" />
        <span class="object-name">{{ object.name }}</span>
        <span v-if="object.createdAt" class="object-at">{{ object.createdAt }}</span>
        <span class="object-what">
          <ProseRuns :text="object.what" />
          <span v-if="object.example" class="object-example"> · {{ object.example }}</span>
          <span v-if="index === 0 && object.runtime" class="object-example"> · in {{ object.runtime }}</span>
        </span>
      </button>
    </li>
  </ol>
</template>

<style scoped>
.object {
  display: grid;
  grid-template-columns: 14px minmax(0, 1fr) auto;
  gap: 2px 10px;
  width: 100%;
  padding: 6px;
  border-radius: var(--radius-control);
  text-align: left;
  transition: background-color var(--motion-quick) ease;
}

.object:not(:disabled):hover {
  background: var(--color-surface-raised);
}

.object:disabled {
  cursor: default;
}

.object-dot {
  position: relative;
  grid-row: 1 / 3;
  width: 14px;
}

.object-dot::before {
  content: '';
  position: absolute;
  top: -6px;
  bottom: -6px;
  left: 6px;
  width: 1px;
  background: var(--color-border-strong);
}

.object-dot::after {
  content: '';
  position: absolute;
  top: 5px;
  left: 3px;
  width: 7px;
  height: 7px;
  border: 1.5px solid var(--color-text-muted);
  border-radius: 9999px;
  background: var(--color-surface);
}

.is-here .object-dot::after {
  border-color: var(--color-accent);
  background: var(--color-accent);
}

.object-name {
  overflow-wrap: anywhere;
  font-family: var(--font-mono);
  font-size: var(--text-small);
  font-weight: 500;
  color: var(--color-text);
}

.object-at {
  font-family: var(--font-mono);
  font-size: var(--text-micro);
  font-weight: 500;
  white-space: nowrap;
  color: var(--color-text-subtle);
}

.object-what {
  grid-column: 2 / 4;
  font-size: var(--text-caption);
  line-height: 1.45;
  color: var(--color-text-muted);
}

.object-example {
  color: var(--color-text-subtle);
}

.hop {
  display: grid;
  grid-template-columns: 14px minmax(0, 1fr);
  gap: 10px;
  padding: 2px 6px;
  font-size: var(--text-micro);
  letter-spacing: 0.02em;
  color: var(--color-text-subtle);
}

.hop-line {
  margin-left: 6px;
  border-left: 1px dashed var(--color-border-field);
}
</style>
