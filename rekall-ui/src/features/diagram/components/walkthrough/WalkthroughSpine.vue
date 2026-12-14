<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import ProseRuns from './ProseRuns.vue'
import WalkthroughChapterSection from './WalkthroughChapterSection.vue'
import WalkthroughNoteCard from './WalkthroughNoteCard.vue'
import WalkthroughShelf from './WalkthroughShelf.vue'
import { revealScrollBehavior } from '@/common/config/motion'
import { relativeTime } from '@/common/format/relative-time'
import { provideStepNotes } from '@/features/diagram/composables/useStepNotes'
import { useWalkthroughNoteStore } from '@/features/diagram/store/walkthrough-note.store'
import { useToastStore } from '@/stores/toast.store'
import { paragraphsOf } from '@/features/diagram/lib/inline-code'
import type { SheetDrift } from '@/features/diagram/lib/link-drift'
import { answerRuns, type AnswerRun } from '@/features/diagram/lib/walkthrough/answer-links'
import { beatMarks } from '@/features/diagram/lib/walkthrough/beat-marks'
import { stepOf, strandedNotes } from '@/features/diagram/lib/walkthrough/step-notes'
import { glossedBlocks, type ProseBlock, type ProseRun } from '@/features/diagram/lib/walkthrough/glossary'
import type { SiblingSheet } from '@/features/diagram/lib/walkthrough/sibling-sheets'
import { variantOfBeat, type BeatChapter, type WalkthroughBeat } from '@/features/diagram/lib/walkthrough/walkthrough-beats'
import type { CodeLinks, Diagram, WalkthroughChapter } from '@/features/diagram/model/diagram'
import type { WalkthroughNote } from '@/features/diagram/model/walkthrough-note'

/**
 * The walkthrough read as an article: the question and its history, the answer with links to its
 * chapters, what to look up beside it, then the scenario and one paragraph per step under its
 * chapter. Stepping scrolls the step being read into view; scrolling the article moves the
 * walkthrough to the step under the reading line. The first use of each term explains itself.
 */
const props = defineProps<{
  diagram: Diagram
  sheetIndex: number
  beats: readonly WalkthroughBeat[]
  chapters: readonly BeatChapter[]
  position: number
  onScenario: boolean
  links: CodeLinks
  drift: SheetDrift
  labels: ReadonlyMap<string, string>
  external: ReadonlySet<string>
  opensTitle: string | null
  askedOn: string | null
  keyboardStepping?: boolean
  /** The sheets that make the same call for the other branches of a chapter, this one among them. */
  siblings?: readonly SiblingSheet[]
}>()

const emit = defineEmits<{ go: [index: number]; stepInto: []; reconcile: []; switchSheet: [sheet: number]; openFile: [file: string] }>()

/** How long a smooth scroll the article started itself is not taken for the reader's own. */
const SCROLL_SETTLE_MS = 600
/** The band of the column whose paragraph counts as the one being read. */
const READING_LINE = '-30% 0px -60% 0px'

const scroller = ref<HTMLElement | null>(null)
const explanation = computed(() => props.diagram.explanation)
const answer = computed(() => paragraphsOf(explanation.value?.answer ?? '').map(answerRuns))
const numbered = computed(() => props.chapters.filter((chapter) => chapter.title !== null))
const linkedRules = computed(() => explanation.value?.invariants.some((rule) => rule.steps.length > 0) ?? false)
const current = computed(() => (props.onScenario ? null : (props.beats[props.position] ?? null)))
const glossed = computed(() => glossedBlocks(proseInReadingOrder(), explanation.value?.terms ?? []))
const previousInputs = computed(() => {
  let last: string | null = null
  return props.beats.map((beat) => {
    const before = last
    if (beat.input !== null) last = beat.input
    return before
  })
})
const words = computed(() => props.diagram.sheets[props.sheetIndex]?.walkthrough?.messages ?? {})
const marks = computed(() => props.beats.map((beat) => beatMarks(beat, explanation.value, props.sheetIndex)))
const stepNotes = provideStepNotes(() => props.diagram, () => props.sheetIndex)
const stranded = computed(() => strandedNotes(stepNotes.notes.value, props.sheetIndex, props.beats, props.diagram.sheets.length))

let observer: IntersectionObserver | null = null
let settleTimer: ReturnType<typeof setTimeout> | null = null
let lastRead: number | null = null

function removeStranded(note: WalkthroughNote): void {
  useWalkthroughNoteStore().remove(note).catch(useToastStore().notifyError)
}

function chapterNumber(chapter: BeatChapter): number {
  return numbered.value.indexOf(chapter) + 1
}

/** Every block of prose the article shows, in the order it is read, so a term is explained where it is first met. */
function proseInReadingOrder(): ProseBlock[] {
  const blocks: ProseBlock[] = answer.value.flatMap((runs, paragraph) => runs.flatMap((run, index) => (run.kind === 'prose' ? [{ id: answerId(paragraph, index), text: run.text }] : [])))
  if (!linkedRules.value) explanation.value?.invariants.forEach((rule, index) => blocks.push({ id: `rule:${index}`, text: rule.text }))
  for (const [index, chapter] of props.chapters.entries()) {
    if (chapter.summary) blocks.push({ id: `summary:${index}`, text: chapter.summary })
    for (const beat of chapter.beats.filter((index) => variantOfBeat(chapter, index) <= 0)) {
      const explain = props.beats[beat]?.explain
      if (explain) blocks.push({ id: `explain:${beat}`, text: explain })
    }
  }
  return blocks
}

function answerId(paragraph: number, run: number): string {
  return `answer:${paragraph}:${run}`
}

function runsOf(id: string): ProseRun[] | undefined {
  return glossed.value.get(id)
}

function linkedChapter(run: AnswerRun & { kind: 'chapter' }): WalkthroughChapter | null {
  return explanation.value?.chapters[run.number - 1] ?? null
}

/** The first beat of a chapter on the open sheet; -1 when it plays on another sheet. */
function chapterStart(chapter: WalkthroughChapter): number {
  if (chapter.sheet !== props.sheetIndex) return -1
  return props.beats.findIndex((beat) => beat.message.number >= chapter.fromMessage && beat.message.number <= chapter.toMessage)
}

function goToChapter(chapter: WalkthroughChapter): void {
  const start = chapterStart(chapter)
  if (start >= 0) emit('go', start)
}


function scrollToActive(behavior: ScrollBehavior): void {
  const element = scroller.value?.querySelector<HTMLElement>(`[data-beat="${props.position}"]`)
  if (!element?.scrollIntoView) return
  releaseScroll()
  settleTimer = setTimeout(releaseScroll, SCROLL_SETTLE_MS)
  element.scrollIntoView({ block: 'center', behavior })
}

function releaseScroll(): void {
  if (settleTimer !== null) clearTimeout(settleTimer)
  settleTimer = null
}

function onRead(entries: IntersectionObserverEntry[]): void {
  if (settleTimer !== null) return
  const reading = entries.filter((entry) => entry.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0]
  if (!reading) return
  const position = Number((reading.target as HTMLElement).dataset.beat)
  if (position === props.position) return
  lastRead = position
  emit('go', position)
}

function observeParagraphs(): void {
  observer?.disconnect()
  if (typeof IntersectionObserver === 'undefined' || !scroller.value) return
  observer = new IntersectionObserver(onRead, { root: scroller.value, rootMargin: READING_LINE })
  scroller.value.querySelectorAll('[data-beat]').forEach((paragraph) => observer?.observe(paragraph))
}

watch(
  () => props.position,
  async (position) => {
    const followedReading = position === lastRead
    lastRead = null
    if (props.onScenario || followedReading) return
    const behavior = props.keyboardStepping ? 'instant' : revealScrollBehavior()
    await nextTick()
    scrollToActive(behavior)
  }
)
watch(
  () => props.beats,
  async () => {
    await nextTick()
    observeParagraphs()
  }
)
onMounted(observeParagraphs)
onBeforeUnmount(() => {
  observer?.disconnect()
  releaseScroll()
})
</script>

<template>
  <div ref="scroller" class="min-h-0 flex-1 overflow-y-auto" data-testid="walkthrough-spine" @wheel.passive="releaseScroll" @pointerdown="releaseScroll" @scrollend="releaseScroll">
    <div class="grid gap-5 px-5 pb-[45vh] pt-5">
      <header>
        <h1 class="text-heading font-medium leading-tight tracking-[-0.015em] text-balance text-text" data-testid="spine-question">{{ diagram.question || diagram.title }}</h1>
        <p class="mt-2 flex flex-wrap items-center gap-1.5 text-caption text-text-subtle">
          <span>Asked with Explain code</span>
          <span v-if="askedOn" class="anchor-chip px-1.5 py-0.5">{{ askedOn }}</span>
          <span :title="diagram.createdAt">· {{ relativeTime(diagram.createdAt) }}</span>
        </p>
        <p v-if="explanation?.provenance" class="provenance" data-testid="spine-provenance">
          <span class="text-text-muted">History</span>
          <span><ProseRuns :text="explanation.provenance" /></span>
        </p>
      </header>

      <template v-if="explanation">
        <div class="grid max-w-[68ch] gap-2 text-body leading-relaxed text-text-muted" data-testid="spine-answer">
          <p v-for="(runs, paragraph) in answer" :key="paragraph">
            <template v-for="(run, index) in runs" :key="index">
              <ProseRuns v-if="run.kind === 'prose'" :text="run.text" :runs="runsOf(answerId(paragraph, index))" />
              <template v-else-if="linkedChapter(run)">
                {{ ' ' }}<button
                  type="button"
                  class="chapter-link focus-ring"
                  :class="{ 'is-failure': linkedChapter(run)!.kind === 'failure' }"
                  :disabled="chapterStart(linkedChapter(run)!) < 0"
                  :title="linkedChapter(run)!.title"
                  :aria-label="`Chapter ${run.number}: ${linkedChapter(run)!.title}`"
                  data-testid="spine-chapter-link"
                  @click="goToChapter(linkedChapter(run)!)"
                >{{ linkedChapter(run)!.kind === 'failure' ? '!' : '§' }}{{ run.number }}</button>
              </template>
            </template>
          </p>
        </div>
        <WalkthroughShelf :explanation="explanation" :beats="beats" :sheet-index="sheetIndex" :current="current" @go="emit('go', $event)" />
        <section v-if="explanation.invariants.length > 0 && !linkedRules" aria-labelledby="spine-rules">
          <h2 id="spine-rules" class="section-label mb-2">Rules that hold</h2>
          <ul class="grid gap-2" data-testid="spine-invariants">
            <li v-for="(rule, index) in explanation.invariants" :key="index" class="grid grid-cols-[16px_minmax(0,1fr)] gap-2 text-small leading-normal text-text-muted">
              <svg viewBox="0 0 16 16" class="mt-0.5 size-4 text-text-subtle" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2.5 13 4.5v3.7c0 2.8-2.1 4.7-5 5.3-2.9-.6-5-2.5-5-5.3V4.5Z" /></svg>
              <span><ProseRuns :text="rule.text" :runs="runsOf(`rule:${index}`)" /></span>
            </li>
          </ul>
        </section>
      </template>
      <div v-else class="grid justify-items-start gap-2 rounded-control border border-dashed border-border-strong px-3 py-2.5 text-small leading-normal text-text-muted" data-testid="spine-outdated">
        <span>This walkthrough was written before walkthroughs carried an answer, rules and chapters. Its steps follow every call in order.</span>
        <AppButton size="sm" variant="secondary" @click="emit('reconcile')">Reconcile to upgrade it</AppButton>
      </div>

      <section v-if="diagram.scenario" aria-labelledby="spine-scenario">
        <h2 id="spine-scenario" class="section-label mb-2">Scenario</h2>
        <dl class="grid gap-1 rounded-control border border-border bg-canvas px-3 py-2.5 text-small leading-normal" data-testid="spine-scenario">
          <div>
            <dt class="sr-only">What happens</dt>
            <dd class="text-text">{{ diagram.scenario.situation }}</dd>
          </div>
          <div class="flex gap-1.5">
            <dt class="shrink-0 text-text-subtle">For example</dt>
            <dd class="min-w-0 break-words font-mono text-caption leading-normal text-text-muted">{{ diagram.scenario.example }}</dd>
          </div>
          <div class="flex gap-1.5">
            <dt class="shrink-0 text-text-subtle">At the end</dt>
            <dd class="min-w-0 text-text-muted">{{ diagram.scenario.outcome }}</dd>
          </div>
        </dl>
      </section>

      <div v-if="siblings && siblings.length > 1" class="grid gap-1.5" data-testid="spine-siblings">
        <p class="text-caption text-text-subtle">The same call, made for each branch</p>
        <div class="sibling-switch" role="group" aria-label="Branch">
          <button v-for="sibling in siblings" :key="sibling.sheet" type="button" class="focus-ring" :aria-pressed="sibling.sheet === sheetIndex" @click="emit('switchSheet', sibling.sheet)">{{ sibling.name }}</button>
        </div>
      </div>

      <WalkthroughChapterSection
        v-for="(chapter, chapterIndex) in chapters"
        :key="chapterIndex"
        :chapter="chapter"
        :chapter-index="chapterIndex"
        :number="chapterNumber(chapter)"
        :beats="beats"
        :position="position"
        :on-scenario="onScenario"
        :links="links"
        :drift="drift"
        :labels="labels"
        :external="external"
        :opens-title="opensTitle"
        :sheet-index="sheetIndex"
        :words="words"
        :glossed="glossed"
        :marks="marks"
        :previous-inputs="previousInputs"
        @go="emit('go', $event)"
        @step-into="emit('stepInto')"
        @open-file="emit('openFile', $event)"
      />

      <section v-if="stranded.length > 0" aria-labelledby="spine-stranded" data-testid="spine-stranded">
        <h2 id="spine-stranded" class="section-label mb-1">Notes on steps no longer drawn</h2>
        <p class="mb-2 text-caption text-text-subtle">The walkthrough was rewritten after these were written; each keeps the step it was on.</p>
        <div class="grid gap-2">
          <WalkthroughNoteCard v-for="note in stranded" :key="note.id" :note="note" :step-label="stepOf(note.sheet, note.message)" @remove="removeStranded(note)" />
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.sibling-switch {
  display: flex;
  flex-wrap: wrap;
  gap: 2px;
  width: fit-content;
  padding: 2px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-control);
}

.sibling-switch button {
  height: 26px;
  padding: 0 10px;
  border-radius: var(--radius-key);
  font-size: var(--text-small);
  color: var(--color-text-subtle);
}

.sibling-switch button[aria-pressed='true'] {
  background: var(--color-surface-raised);
  box-shadow: var(--shadow-key);
  color: var(--color-text);
}

.provenance {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 8px;
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid var(--color-border);
  font-size: var(--text-caption);
  line-height: 1.5;
  color: var(--color-text-subtle);
}

.chapter-link {
  display: inline-flex;
  align-items: center;
  height: 18px;
  padding: 0 6px;
  border: 1px solid var(--color-border-strong);
  border-radius: 9999px;
  font-family: var(--font-mono);
  font-size: var(--text-micro);
  font-weight: 500;
  white-space: nowrap;
  vertical-align: 1px;
  color: var(--color-text-muted);
  transition:
    border-color var(--motion-quick) ease,
    color var(--motion-quick) ease;
}

.chapter-link:not(:disabled):hover {
  border-color: var(--color-accent);
  color: var(--color-accent-strong);
}

.chapter-link:disabled {
  border-style: dashed;
  cursor: default;
}

.chapter-link.is-failure {
  color: var(--color-danger);
}

</style>
