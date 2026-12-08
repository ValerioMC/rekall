<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import ProseRuns from './ProseRuns.vue'
import WalkthroughParagraph from './WalkthroughParagraph.vue'
import { revealScrollBehavior } from '@/common/config/motion'
import { relativeTime } from '@/common/format/relative-time'
import { paragraphsOf } from '@/features/diagram/lib/inline-code'
import { keyTone, worstTone, type SheetDrift } from '@/features/diagram/lib/link-drift'
import type { BeatChapter, WalkthroughBeat } from '@/features/diagram/lib/walkthrough/walkthrough-beats'
import type { CodeLinks, Diagram } from '@/features/diagram/model/diagram'

/**
 * The walkthrough read as an article: the question, its answer and the rules that hold first,
 * then the scenario and one paragraph per step under its chapter. Stepping scrolls the step being
 * read into view; scrolling the article moves the walkthrough to the step under the reading line.
 */
const props = defineProps<{
  diagram: Diagram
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
}>()

const emit = defineEmits<{ go: [index: number]; stepInto: []; reconcile: [] }>()

/** How long a smooth scroll the article started itself is not taken for the reader's own. */
const SCROLL_SETTLE_MS = 600
/** The band of the column whose paragraph counts as the one being read. */
const READING_LINE = '-30% 0px -60% 0px'

const scroller = ref<HTMLElement | null>(null)
const explanation = computed(() => props.diagram.explanation)
const answer = computed(() => paragraphsOf(explanation.value?.answer ?? ''))
const numbered = computed(() => props.chapters.filter((chapter) => chapter.title !== null))

let observer: IntersectionObserver | null = null
let settleTimer: ReturnType<typeof setTimeout> | null = null
let lastRead: number | null = null

function chapterNumber(chapter: BeatChapter): number {
  return numbered.value.indexOf(chapter) + 1
}

function chapterTone(chapter: BeatChapter) {
  return worstTone(chapter.beats.map((index) => keyTone(props.drift, props.beats[index]!.key)))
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
      </header>

      <template v-if="explanation">
        <div class="grid max-w-[68ch] gap-2 text-body leading-relaxed text-text-muted" data-testid="spine-answer">
          <p v-for="(paragraph, index) in answer" :key="index"><ProseRuns :text="paragraph" /></p>
        </div>
        <section v-if="explanation.invariants.length > 0" aria-labelledby="spine-rules">
          <h2 id="spine-rules" class="section-label mb-2">Rules that hold</h2>
          <ul class="grid gap-2" data-testid="spine-invariants">
            <li v-for="(rule, index) in explanation.invariants" :key="index" class="grid grid-cols-[16px_minmax(0,1fr)] gap-2 text-small leading-normal text-text-muted">
              <svg viewBox="0 0 16 16" class="mt-0.5 size-4 text-text-subtle" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2.5 13 4.5v3.7c0 2.8-2.1 4.7-5 5.3-2.9-.6-5-2.5-5-5.3V4.5Z" /></svg>
              <span><ProseRuns :text="rule" /></span>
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

      <section v-for="(chapter, chapterIndex) in chapters" :key="chapterIndex" class="grid gap-1" :aria-label="chapter.title ?? 'Steps'" data-testid="spine-chapter">
        <template v-if="chapter.title">
          <h2 class="mt-2 flex items-baseline gap-2.5 text-title font-semibold tracking-[-0.01em] text-text">
            <span class="chapter-number font-mono tabular-nums">{{ chapterNumber(chapter) }}</span>
            <span class="min-w-0">{{ chapter.title }}</span>
            <span v-if="chapterTone(chapter)" class="chapter-drift" :class="`is-${chapterTone(chapter)}`" aria-label="Its code drifted" />
          </h2>
          <p v-if="chapter.summary" class="mb-1 leading-relaxed text-text-muted"><ProseRuns :text="chapter.summary" /></p>
        </template>
        <WalkthroughParagraph
          v-for="index in chapter.beats"
          :key="beats[index]!.key"
          :beat="beats[index]!"
          :index="index"
          :active="!onScenario && index === position"
          :played="!onScenario && index < position"
          :sources="links[beats[index]!.key] ?? []"
          :drift="drift"
          :labels="labels"
          :external="external"
          :opens-title="opensTitle"
          @select="emit('go', index)"
          @step-into="emit('stepInto')"
        />
      </section>
    </div>
  </div>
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
</style>
