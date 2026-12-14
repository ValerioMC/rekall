<script setup lang="ts">
import { computed } from 'vue'
import ProseRuns from './ProseRuns.vue'
import StepChip from './StepChip.vue'
import StepValues from './StepValues.vue'
import WalkthroughEnds from './WalkthroughEnds.vue'
import WalkthroughStepNotes from './WalkthroughStepNotes.vue'
import { injectStepNotes } from '@/features/diagram/composables/useStepNotes'
import { notesAtBeat } from '@/features/diagram/lib/walkthrough/step-notes'
import { baseOf, spanLabel } from '@/features/diagram/lib/source-label'
import { DRIFT_LABEL, keyTone, linkDriftOf, liveSource, type SheetDrift } from '@/features/diagram/lib/link-drift'
import type { BeatMark, VariantNote } from '@/features/diagram/lib/walkthrough/beat-marks'
import type { ProseRun } from '@/features/diagram/lib/walkthrough/glossary'
import type { WalkthroughBeat } from '@/features/diagram/lib/walkthrough/walkthrough-beats'
import type { SourceLocation } from '@/features/diagram/model/diagram'

/**
 * One step of the walkthrough as a paragraph of the article: the call, why it happens and where
 * its code is. The step being read also shows who calls whom, what goes in and comes out, and
 * offers to step into a call that has a sheet of its own.
 */
const props = defineProps<{
  beat: WalkthroughBeat
  index: number
  active: boolean
  played: boolean
  sources: readonly SourceLocation[]
  drift: SheetDrift
  labels: ReadonlyMap<string, string>
  external: ReadonlySet<string>
  /** The title of the sheet this call opens, when it opens one. */
  opensTitle: string | null
  /** The explanation with the terms it uses first marked. */
  explainRuns?: readonly ProseRun[]
  marks?: readonly BeatMark[]
  variantNote?: VariantNote | null
  /** The beat that raises this failure on the open sheet; -1 when it is elsewhere or there is none. */
  raisedAtIndex?: number
  failure?: boolean
  /** The input of the nearest step before that has one, to mark what changed. */
  previousInput?: string | null
}>()

const MARK_VERB: Record<BeatMark['kind'], string> = { makes: 'makes', uses: 'uses', enforces: 'enforces' }

const emit = defineEmits<{ select: []; stepInto: []; go: [index: number]; openFile: [file: string] }>()

const stepNotes = injectStepNotes()
const noteCount = computed(() => (stepNotes ? notesAtBeat(stepNotes.notes.value, stepNotes.sheetIndex.value, props.beat).length : 0))
const hasMarks = computed(() => (props.marks?.length ?? 0) > 0 || props.variantNote || props.beat.loop || (!props.active && noteCount.value > 0))

const tone = computed(() => keyTone(props.drift, props.beat.key))
const where = computed(() =>
  props.sources.map((source, index) => ({ file: source.file, label: `${baseOf(source.file)} · ${spanLabel(liveSource(source, linkDriftOf(props.drift, props.beat.key, index)))}` }))
)
</script>

<template>
  <article
    class="paragraph"
    :class="{ 'is-active': active, 'is-played': played, 'is-failure': failure }"
    :aria-current="active ? 'step' : undefined"
    :data-beat="index"
    data-testid="walkthrough-paragraph"
    @click="emit('select')"
  >
    <span class="paragraph-number font-mono tabular-nums">{{ index + 1 }}</span>
    <h3 class="flex min-w-0 flex-wrap items-baseline gap-2 font-mono text-small leading-snug">
      <span class="paragraph-call break-words">{{ beat.message.text || '(no text)' }}</span>
      <span v-if="tone" class="drift-mark" :class="`is-${tone}`" data-testid="paragraph-drift">{{ DRIFT_LABEL[tone] }}</span>
    </h3>
    <p v-if="beat.explain" class="paragraph-explain col-start-2 leading-relaxed"><ProseRuns :text="beat.explain" :runs="explainRuns" /></p>
    <p v-if="beat.raisedAt" class="col-start-2 flex items-center gap-1.5 text-caption text-text-subtle" data-testid="paragraph-raised-at">
      raised at <StepChip :reference="beat.raisedAt" :playable="(raisedAtIndex ?? -1) >= 0" failure @play="emit('go', raisedAtIndex!)" />
    </p>
    <p v-if="hasMarks" class="col-start-2 flex flex-wrap items-center gap-x-1.5 gap-y-1" data-testid="paragraph-marks">
      <span v-for="mark in marks" :key="`${mark.kind}-${mark.label}`" class="mark" :class="`is-${mark.kind}`" :title="mark.detail">
        {{ MARK_VERB[mark.kind] }} <b>{{ mark.label }}</b>
      </span>
      <span v-if="variantNote" class="mark" :class="variantNote.differs ? 'is-differs' : 'is-same'" data-testid="paragraph-variant">{{ variantNote.differs ? 'differs by branch' : 'same in every branch' }}</span>
      <span v-if="variantNote && variantNote.also.length > 0" class="siblings">also {{ variantNote.also.join(' · ') }}</span>
      <span v-if="beat.loop" class="mark is-loop" data-testid="paragraph-loop">
        <svg viewBox="0 0 16 16" class="size-3 shrink-0" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12.5 6.5A5 5 0 0 0 3.6 5M3.5 9.5a5 5 0 0 0 8.9 1.5M3.5 2.5V5h2.5M12.5 13.5V11H10" /></svg>
        {{ beat.loop.passes }} {{ beat.loop.passes === 1 ? 'pass' : 'passes' }}<template v-if="beat.loop.note"> · {{ beat.loop.note }}</template>
      </span>
      <span v-if="!active && noteCount > 0" class="mark" data-testid="paragraph-note-count">{{ noteCount }} {{ noteCount === 1 ? 'note' : 'notes' }}</span>
    </p>
    <template v-if="active">
      <WalkthroughEnds class="col-start-2 mt-0.5" :message="beat.message" :labels="labels" :external="external" />
      <StepValues class="col-start-2" :motion="beat.motion" :input="beat.input" :output="beat.output" :previous-input="previousInput ?? null" />
      <button
        v-if="beat.opens !== null"
        class="step-into focus-ring col-start-2 flex items-center gap-2.5 rounded-control border px-2.5 py-2 text-left transition-colors"
        data-testid="walkthrough-step-into"
        @click.stop="emit('stepInto')"
      >
        <svg viewBox="0 0 16 16" class="size-4 shrink-0" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 3v6.5h8M9 6.5l3 3-3 3" /></svg>
        <span class="min-w-0 flex-1">
          <span class="block text-small font-semibold">Step into this call</span>
          <span v-if="opensTitle" class="block truncate text-caption opacity-80">{{ opensTitle }}</span>
        </span>
        <kbd>↵</kbd>
      </button>
    </template>
    <WalkthroughStepNotes v-if="active" class="col-start-2 mt-1" :beat="beat" />
    <p v-if="where.length > 0" class="where col-start-2" data-testid="paragraph-where">
      <template v-for="source in where" :key="source.label">
        <button v-if="active" type="button" class="focus-ring" :title="`Open ${source.file}`" @click.stop="emit('openFile', source.file)">{{ source.label }}</button>
        <span v-else>{{ source.label }}</span>
      </template>
    </p>
  </article>
</template>

<style scoped>
.paragraph {
  display: grid;
  grid-template-columns: 28px minmax(0, 1fr);
  gap: 6px 8px;
  padding: 10px 12px;
  border: 1px solid transparent;
  border-radius: var(--radius-card);
  cursor: pointer;
  transition:
    background-color var(--motion-quick) ease,
    border-color var(--motion-quick) ease;
}

.paragraph-number {
  padding-top: 1px;
  font-size: var(--text-caption);
  font-weight: 500;
  color: var(--color-text-subtle);
}

.paragraph-call {
  color: var(--color-text-muted);
}

.paragraph-explain {
  color: var(--color-text-muted);
}

.is-played .paragraph-number {
  color: color-mix(in srgb, var(--color-accent) 70%, var(--color-text-subtle));
}

.is-active {
  border-color: var(--color-border-strong);
  background: var(--color-surface);
}

.is-active .paragraph-number {
  color: var(--color-accent);
}

.is-active .paragraph-call,
.is-active .paragraph-explain {
  color: var(--color-text);
}

@media (hover: hover) and (pointer: fine) {
  .paragraph:not(.is-active):hover {
    background: color-mix(in srgb, var(--color-surface) 60%, transparent);
  }
}

.mark {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 20px;
  padding: 0 7px;
  border-radius: var(--radius-key);
  font-size: var(--text-micro);
  white-space: nowrap;
  color: var(--color-text-muted);
  background: var(--color-surface-raised);
}

.mark b {
  font-family: var(--font-mono);
  font-weight: 500;
  color: var(--color-text);
}

.mark.is-differs {
  color: var(--color-text);
  box-shadow: inset 0 0 0 1px var(--color-border-strong);
}

.mark.is-same {
  background: none;
  box-shadow: inset 0 0 0 1px var(--color-border);
  color: var(--color-text-subtle);
}

.mark.is-loop {
  height: auto;
  min-height: 20px;
  padding: 2px 7px;
  white-space: normal;
}

.siblings {
  font-family: var(--font-mono);
  font-size: var(--text-micro);
  color: var(--color-text-subtle);
}

.is-failure .paragraph-number {
  color: var(--color-danger);
}

.mark.is-enforces b {
  font-family: var(--font-sans);
}

.where {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 10px;
  font-family: var(--font-mono);
  font-size: var(--text-caption);
  color: var(--color-text-subtle);
}

.where button {
  color: var(--color-text-subtle);
  text-decoration: underline dotted var(--color-border-field);
  text-underline-offset: 3px;
}

.where button:hover {
  color: var(--color-text);
}

.drift-mark {
  padding: 0 5px;
  border-radius: var(--radius-key);
  font-family: var(--font-sans);
  font-size: var(--text-micro);
  font-weight: 500;
  white-space: nowrap;
  color: var(--color-warn);
  background: var(--color-warn-soft);
}

.drift-mark.is-broken {
  color: var(--color-danger);
  background: var(--color-danger-soft);
}

.step-into {
  color: var(--color-accent-strong);
  border-color: color-mix(in srgb, var(--color-accent) 45%, transparent);
  background: color-mix(in srgb, var(--color-accent) 8%, transparent);
}

.step-into:hover {
  background: color-mix(in srgb, var(--color-accent) 14%, transparent);
}
</style>
