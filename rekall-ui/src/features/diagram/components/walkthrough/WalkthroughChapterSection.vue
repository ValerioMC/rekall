<script setup lang="ts">
import { computed, ref } from 'vue'
import ProseRuns from './ProseRuns.vue'
import StepChip from './StepChip.vue'
import WalkthroughParagraph from './WalkthroughParagraph.vue'
import { keyTone, worstTone, type SheetDrift } from '@/features/diagram/lib/link-drift'
import { messageKey } from '@/features/diagram/lib/scene/sequence-scene'
import { beatIndexOfReference } from '@/features/diagram/lib/walkthrough/step-reference'
import { siblingNumbers, variantOfBeat, type BeatChapter, type WalkthroughBeat } from '@/features/diagram/lib/walkthrough/walkthrough-beats'
import type { BeatMark, VariantNote } from '@/features/diagram/lib/walkthrough/beat-marks'
import type { ProseRun } from '@/features/diagram/lib/walkthrough/glossary'
import type { CodeLinks, WalkthroughMessage } from '@/features/diagram/model/diagram'

/**
 * One chapter of the article: its title and summary, then a paragraph per step. A chapter that
 * tells several branches the same way shows one of them at a time, following the step being
 * read, with what really differs between them; a failure chapter is marked as such.
 */
const props = defineProps<{
  chapter: BeatChapter
  chapterIndex: number
  number: number
  beats: readonly WalkthroughBeat[]
  position: number
  onScenario: boolean
  links: CodeLinks
  drift: SheetDrift
  labels: ReadonlyMap<string, string>
  external: ReadonlySet<string>
  opensTitle: string | null
  sheetIndex: number
  words: Readonly<Record<string, WalkthroughMessage>>
  glossed: ReadonlyMap<string, ProseRun[]>
  marks: readonly (readonly BeatMark[])[]
  previousInputs: readonly (string | null)[]
}>()

const emit = defineEmits<{ go: [index: number]; stepInto: []; openFile: [file: string] }>()

const picked = ref(0)

const failure = computed(() => props.chapter.kind === 'failure')
const tone = computed(() => worstTone(props.chapter.beats.map((index) => keyTone(props.drift, props.beats[index]!.key))))
const reading = computed(() => (props.onScenario ? -1 : variantOfBeat(props.chapter, props.position)))
const chosen = computed(() => (reading.value >= 0 ? reading.value : picked.value))
const shown = computed(() => {
  if (props.chapter.variants.length === 0) return props.chapter.beats
  return props.chapter.beats.filter((index) => [-1, chosen.value].includes(variantOfBeat(props.chapter, index)))
})

function choose(variant: number): void {
  picked.value = variant
  const first = props.chapter.variants[variant]?.beats[0]
  if (first !== undefined) emit('go', first)
}

function target(reference: string): number {
  return beatIndexOfReference(props.beats, reference, props.sheetIndex)
}

function siblingExplains(index: number): (string | null)[] {
  return siblingNumbers(props.chapter, props.beats[index]!, index).map((number) => props.words[messageKey(number)]?.explain ?? null)
}

/** Whether the step reads differently in another branch, and where the same step sits in the others. */
function variantNote(index: number): VariantNote | null {
  const beat = props.beats[index]!
  const siblings = siblingNumbers(props.chapter, beat, index)
  if (siblings.length === 0) return null
  const [first, ...others] = siblingExplains(index)
  return {
    differs: others.some((explain) => explain !== null && explain !== first),
    also: siblings.filter((number) => number !== beat.message.number).map(messageKey)
  }
}

/** A branch tells only what differs; where it says nothing, the first branch's words stand for it. */
function readable(index: number): WalkthroughBeat {
  const beat = props.beats[index]!
  if (beat.explain !== null) return beat
  return { ...beat, explain: siblingExplains(index)[0] ?? null }
}
</script>

<template>
  <section class="grid gap-1" :class="{ 'is-failure': failure }" :aria-label="chapter.title ?? 'Steps'" data-testid="spine-chapter">
    <template v-if="chapter.title">
      <h2 class="mt-2 flex items-baseline gap-2.5 text-title font-semibold tracking-[-0.01em] text-text">
        <span class="chapter-number font-mono tabular-nums" :aria-label="failure ? 'What goes wrong' : undefined">{{ failure ? '!' : number }}</span>
        <span class="min-w-0">{{ chapter.title }}</span>
        <span v-if="tone" class="chapter-drift" :class="`is-${tone}`" aria-label="Its code drifted" />
      </h2>
      <p v-if="chapter.summary" class="mb-1 leading-relaxed text-text-muted"><ProseRuns :text="chapter.summary" :runs="glossed.get(`summary:${chapterIndex}`)" /></p>
    </template>

    <template v-if="chapter.variants.length > 0">
      <div class="variants" role="group" :aria-label="`Branches of ${chapter.title ?? 'this chapter'}`" data-testid="chapter-variants">
        <button v-for="(variant, index) in chapter.variants" :key="variant.name" type="button" class="focus-ring" :aria-pressed="index === chosen" @click="choose(index)">{{ variant.name }}</button>
      </div>
      <div v-if="chapter.differences.length > 0" class="differences" data-testid="chapter-differences">
        <h3 class="text-small font-semibold text-text">What differs</h3>
        <p v-for="difference in chapter.differences" :key="difference.topic" class="difference">
          <span class="text-text-subtle">{{ difference.topic }}</span>
          <span>
            <ProseRuns :text="difference.text" />
            <span v-if="difference.steps.length > 0" class="ml-1 inline-flex flex-wrap gap-1 align-[1px]">
              <StepChip v-for="reference in difference.steps" :key="reference" :reference="reference" :playable="target(reference) >= 0" @play="emit('go', target(reference))" />
            </span>
          </span>
        </p>
      </div>
    </template>

    <WalkthroughParagraph
      v-for="index in shown"
      :key="beats[index]!.key"
      :beat="readable(index)"
      :index="index"
      :active="!onScenario && index === position"
      :played="!onScenario && index < position"
      :sources="links[beats[index]!.key] ?? []"
      :drift="drift"
      :labels="labels"
      :external="external"
      :opens-title="opensTitle"
      :explain-runs="beats[index]!.explain === null ? undefined : glossed.get(`explain:${index}`)"
      :marks="marks[index] ?? []"
      :variant-note="variantNote(index)"
      :raised-at-index="beats[index]!.raisedAt === null ? -1 : target(beats[index]!.raisedAt!)"
      :failure="failure"
      :previous-input="previousInputs[index] ?? null"
      @select="emit('go', index)"
      @open-file="emit('openFile', $event)"
      @step-into="emit('stepInto')"
      @go="emit('go', $event)"
    />
  </section>
</template>

<style scoped>
.chapter-number {
  position: relative;
  top: -2px;
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 20px;
  height: 20px;
  border: 1px solid var(--color-border-strong);
  border-radius: 999px;
  font-size: var(--text-micro);
  font-weight: 500;
  color: var(--color-text-subtle);
}

.is-failure .chapter-number {
  border-color: color-mix(in srgb, var(--color-danger) 45%, transparent);
  color: var(--color-danger);
}

.chapter-drift {
  width: 6px;
  height: 6px;
  flex-shrink: 0;
  align-self: center;
  border-radius: 999px;
  background: var(--color-warn);
}

.chapter-drift.is-broken {
  background: var(--color-danger);
}

.variants {
  display: flex;
  flex-wrap: wrap;
  gap: 2px;
  width: fit-content;
  margin: 4px 0;
  padding: 2px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-control);
}

.variants button {
  height: 26px;
  padding: 0 10px;
  border-radius: var(--radius-key);
  font-size: var(--text-small);
  color: var(--color-text-subtle);
  transition:
    background-color var(--motion-quick) ease,
    color var(--motion-quick) ease;
}

.variants button[aria-pressed='true'] {
  background: var(--color-surface-raised);
  box-shadow: var(--shadow-key);
  color: var(--color-text);
}

.variants button:hover:not([aria-pressed='true']) {
  color: var(--color-text);
}

.differences {
  display: grid;
  gap: 8px;
  margin: 4px 0 6px;
  padding: 10px 12px;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-card);
  background: var(--color-surface);
}

.difference {
  display: grid;
  grid-template-columns: 96px minmax(0, 1fr);
  gap: 8px;
  font-size: var(--text-caption);
  line-height: 1.5;
  color: var(--color-text-muted);
}
</style>
