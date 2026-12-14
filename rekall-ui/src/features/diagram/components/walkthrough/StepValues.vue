<script setup lang="ts">
import { computed } from 'vue'
import { changedSince, fieldsOf, isStructured, type StepField } from '@/features/diagram/lib/walkthrough/step-values'
import type { BeatMotion } from '@/features/diagram/lib/walkthrough/walkthrough-beats'

/** What goes into a step and comes out of it: one value per row when written as fields, the input's changes since the step before marked. */
const props = defineProps<{ motion: BeatMotion; input: string | null; output: string | null; previousInput: string | null }>()

interface ShownValue {
  readonly name: string
  readonly text: string
  readonly fields: readonly StepField[]
  readonly changed: ReadonlyMap<string, string>
}

const values = computed<ShownValue[]>(() => {
  const named: [string, string | null][] = props.motion === 'reply' ? [['Returns', props.output]] : [['Input', props.input], ['Output', props.output]]
  const before = fieldsOf(props.previousInput)
  return named.flatMap(([name, text]) => {
    if (text === null) return []
    const fields = fieldsOf(text)
    return [{ name, text, fields, changed: name === 'Input' ? changedSince(fields, before) : new Map() }]
  })
})
</script>

<template>
  <dl v-if="values.length > 0" class="grid gap-2" data-testid="paragraph-values">
    <div v-for="value in values" :key="value.name" class="grid grid-cols-[64px_minmax(0,1fr)] gap-2">
      <dt class="pt-0.5 text-caption text-text-subtle">{{ value.name }}</dt>
      <dd v-if="isStructured(value.fields)" class="grid gap-px" data-testid="value-fields">
        <p v-for="(field, index) in value.fields" :key="index" class="value-row" :class="{ 'is-whole': field.name === null }">
          <span v-if="field.name !== null" class="value-name">{{ field.name }}</span>
          <span class="value-text">
            {{ field.value }}
            <span v-if="field.name !== null && value.changed.has(field.name)" class="value-changed" :title="`was ${value.changed.get(field.name)}`" data-testid="value-changed">changed</span>
          </span>
        </p>
      </dd>
      <dd v-else class="max-h-[120px] overflow-auto whitespace-pre-wrap break-words font-mono text-caption leading-relaxed text-text">{{ value.text }}</dd>
    </div>
  </dl>
</template>

<style scoped>
.value-row {
  display: grid;
  grid-template-columns: minmax(70px, 34%) minmax(0, 1fr);
  gap: 10px;
  padding: 3px 6px;
  border-radius: var(--radius-key);
  font-family: var(--font-mono);
  font-size: var(--text-caption);
  line-height: 1.5;
}

.value-row:nth-child(odd) {
  background: color-mix(in srgb, var(--color-surface-raised) 55%, transparent);
}

.value-row.is-whole {
  grid-template-columns: minmax(0, 1fr);
}

.value-name {
  overflow-wrap: anywhere;
  color: var(--color-text-subtle);
}

.value-text {
  overflow-wrap: anywhere;
  color: var(--color-text);
}

.is-whole .value-text {
  color: var(--color-text-muted);
}

.value-changed {
  margin-left: 6px;
  padding: 1px 5px;
  border-radius: var(--radius-key);
  font-family: var(--font-sans);
  font-size: var(--text-micro);
  font-weight: 500;
  white-space: nowrap;
  color: var(--color-text);
  box-shadow: inset 0 0 0 1px var(--color-border-strong);
}
</style>
