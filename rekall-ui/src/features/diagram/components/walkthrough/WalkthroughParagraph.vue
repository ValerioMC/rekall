<script setup lang="ts">
import { computed } from 'vue'
import ProseRuns from './ProseRuns.vue'
import WalkthroughEnds from './WalkthroughEnds.vue'
import { baseOf, spanLabel } from '@/features/diagram/lib/source-label'
import { DRIFT_LABEL, keyTone, linkDriftOf, liveSource, type SheetDrift } from '@/features/diagram/lib/link-drift'
import type { BeatMark } from '@/features/diagram/lib/walkthrough/beat-marks'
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
}>()

const MARK_VERB: Record<BeatMark['kind'], string> = { makes: 'makes', uses: 'uses', enforces: 'enforces' }

const emit = defineEmits<{ select: []; stepInto: [] }>()

const tone = computed(() => keyTone(props.drift, props.beat.key))
const where = computed(() => {
  const first = props.sources[0]
  return first ? `${baseOf(first.file)} · ${spanLabel(liveSource(first, linkDriftOf(props.drift, props.beat.key, 0)))}` : null
})
const values = computed(() => {
  const { motion, input, output } = props.beat
  const shown = motion === 'reply' ? [{ name: 'Returns', text: output }] : [{ name: 'Input', text: input }, { name: 'Output', text: output }]
  return shown.filter((value): value is { name: string; text: string } => value.text !== null)
})
</script>

<template>
  <article
    class="paragraph"
    :class="{ 'is-active': active, 'is-played': played }"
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
    <p v-if="marks && marks.length > 0" class="col-start-2 flex flex-wrap gap-x-1.5 gap-y-1" data-testid="paragraph-marks">
      <span v-for="mark in marks" :key="`${mark.kind}-${mark.label}`" class="mark" :class="`is-${mark.kind}`" :title="mark.detail">
        {{ MARK_VERB[mark.kind] }} <b>{{ mark.label }}</b>
      </span>
    </p>
    <template v-if="active">
      <WalkthroughEnds class="col-start-2 mt-0.5" :message="beat.message" :labels="labels" :external="external" />
      <dl v-if="values.length > 0" class="col-start-2 grid gap-1.5" data-testid="paragraph-values">
        <div v-for="value in values" :key="value.name" class="grid grid-cols-[64px_minmax(0,1fr)] gap-2">
          <dt class="pt-0.5 text-caption text-text-subtle">{{ value.name }}</dt>
          <dd class="max-h-[120px] overflow-auto whitespace-pre-wrap break-words font-mono text-caption leading-relaxed text-text">{{ value.text }}</dd>
        </div>
      </dl>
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
    <p v-if="where" class="col-start-2 font-mono text-caption text-text-subtle">{{ where }}</p>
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

.mark.is-enforces b {
  font-family: var(--font-sans);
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
