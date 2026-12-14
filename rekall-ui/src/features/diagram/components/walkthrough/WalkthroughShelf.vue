<script setup lang="ts">
import { computed, ref } from 'vue'
import ProseRuns from './ProseRuns.vue'
import StepChip from './StepChip.vue'
import WalkthroughObjects from './WalkthroughObjects.vue'
import { beatIndexOfReference } from '@/features/diagram/lib/walkthrough/step-reference'
import type { WalkthroughBeat } from '@/features/diagram/lib/walkthrough/walkthrough-beats'
import type { DiagramExplanation } from '@/features/diagram/model/diagram'

/**
 * What the reader looks up while reading, kept folded under the answer: the objects the request
 * makes, the rules with the steps that enforce them, and the terms. Only what the explanation
 * carries is offered.
 */
const props = defineProps<{
  explanation: DiagramExplanation
  beats: readonly WalkthroughBeat[]
  sheetIndex: number
  /** The beat being read, none on the scenario. */
  current: WalkthroughBeat | null
}>()

const emit = defineEmits<{ go: [index: number] }>()

type Shelf = 'objects' | 'rules' | 'terms'

const open = ref<ReadonlySet<Shelf>>(new Set())

const linkedRules = computed(() => props.explanation.invariants.some((rule) => rule.steps.length > 0))
const shelves = computed(() => {
  const offered: { shelf: Shelf; label: string; count: number }[] = []
  if (props.explanation.objects.length > 0) offered.push({ shelf: 'objects', label: 'Objects', count: props.explanation.objects.length })
  if (linkedRules.value) offered.push({ shelf: 'rules', label: 'Rules that hold', count: props.explanation.invariants.length })
  if (props.explanation.terms.length > 0) offered.push({ shelf: 'terms', label: 'Terms', count: props.explanation.terms.length })
  return offered
})

function toggle(shelf: Shelf): void {
  const next = new Set(open.value)
  if (!next.delete(shelf)) next.add(shelf)
  open.value = next
}

function target(reference: string): number {
  return beatIndexOfReference(props.beats, reference, props.sheetIndex)
}
</script>

<template>
  <section v-if="shelves.length > 0" class="grid gap-2" aria-label="Reference" data-testid="walkthrough-shelf">
    <div class="flex flex-wrap gap-1.5">
      <button
        v-for="offer in shelves"
        :key="offer.shelf"
        type="button"
        class="shelf-key focus-ring"
        :aria-expanded="open.has(offer.shelf)"
        :aria-controls="`shelf-${offer.shelf}`"
        :data-testid="`shelf-${offer.shelf}`"
        @click="toggle(offer.shelf)"
      >
        {{ offer.label }}
        <span class="shelf-count tabular-nums">{{ offer.count }}</span>
      </button>
    </div>

    <div v-if="open.has('objects')" id="shelf-objects" class="shelf-panel">
      <h3 class="panel-title">What the request creates, in order</h3>
      <WalkthroughObjects :objects="explanation.objects" :beats="beats" :sheet-index="sheetIndex" :current="current" @go="emit('go', $event)" />
    </div>

    <div v-if="open.has('rules')" id="shelf-rules" class="shelf-panel">
      <h3 class="panel-title">Rules that hold, with the steps that enforce them</h3>
      <ol class="grid gap-2" data-testid="shelf-rules-list">
        <li v-for="(rule, index) in explanation.invariants" :key="index" class="rule">
          <span class="rule-number font-mono tabular-nums">{{ index + 1 }}</span>
          <span>
            <ProseRuns :text="rule.text" />
            <span v-if="rule.steps.length > 0" class="rule-steps">
              <StepChip v-for="reference in rule.steps" :key="reference" :reference="reference" :playable="target(reference) >= 0" @play="emit('go', target(reference))" />
            </span>
          </span>
        </li>
      </ol>
    </div>

    <div v-if="open.has('terms')" id="shelf-terms" class="shelf-panel">
      <h3 class="panel-title">Terms</h3>
      <dl class="grid gap-1.5" data-testid="shelf-terms-list">
        <template v-for="term in explanation.terms" :key="term.term">
          <dt class="font-mono text-small font-medium text-text">
            {{ term.term }}<span v-if="term.aliases.length > 0" class="font-sans font-normal text-text-subtle"> · {{ term.aliases.join(', ') }}</span>
          </dt>
          <dd class="mb-1 text-caption leading-normal text-text-muted"><ProseRuns :text="term.definition" /></dd>
        </template>
      </dl>
    </div>
  </section>
</template>

<style scoped>
.shelf-key {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 10px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-control);
  font-size: var(--text-small);
  color: var(--color-text-muted);
  transition:
    background-color var(--motion-quick) ease,
    border-color var(--motion-quick) ease,
    color var(--motion-quick) ease;
}

.shelf-key:hover {
  border-color: var(--color-border-strong);
  color: var(--color-text);
}

.shelf-key[aria-expanded='true'] {
  border-color: var(--color-border-strong);
  background: var(--color-surface);
  color: var(--color-text);
}

.shelf-count {
  font-family: var(--font-mono);
  font-size: var(--text-micro);
  font-weight: 500;
  color: var(--color-text-subtle);
}

.shelf-panel {
  display: grid;
  gap: 10px;
  padding: 12px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-card);
  background: var(--color-surface);
}

.panel-title {
  font-size: var(--text-small);
  font-weight: 600;
  color: var(--color-text);
}

.rule {
  display: grid;
  grid-template-columns: 16px minmax(0, 1fr);
  gap: 8px;
  font-size: var(--text-small);
  line-height: 1.5;
  color: var(--color-text-muted);
}

.rule-number {
  padding-top: 1px;
  font-size: var(--text-caption);
  color: var(--color-text-subtle);
}

.rule-steps {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-left: 4px;
  vertical-align: 1px;
}
</style>
