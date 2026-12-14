<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import DiagramViewport from '@/features/diagram/components/canvas/DiagramViewport.vue'
import SequenceDrawing from '@/features/diagram/components/sequence/SequenceDrawing.vue'
import DiagramToolbar from '@/features/diagram/components/viewer/DiagramToolbar.vue'
import WalkthroughPulse from './WalkthroughPulse.vue'
import { useDiagramCamera } from '@/features/diagram/composables/useDiagramCamera'
import { elementBoxOf } from '@/features/diagram/lib/drawing-boxes'
import { centre, union } from '@/features/diagram/lib/layout/geometry'
import { centreOn, fitInside, zoomAt, type Box, type Camera } from '@/features/diagram/lib/viewport'
import { messageKey } from '@/features/diagram/lib/scene/sequence-scene'
import type { Spotlight } from '@/features/diagram/lib/emphasis'
import type { SheetDrawing } from '@/features/diagram/lib/sheet-drawing'
import type { BeatChapter, WalkthroughBeat } from '@/features/diagram/lib/walkthrough/walkthrough-beats'
import type { CodeLinks } from '@/features/diagram/model/diagram'

type SequenceSheet = Extract<SheetDrawing, { drawing: 'sequence' }>
type Framing = 'chapter' | 'whole'

/**
 * The sequence that supports the article, on a canvas that pans and zooms like the Diagrams
 * viewer. Each step frames the chapter it belongs to, or the whole sheet, and the reader can
 * still move the camera by hand until the next step.
 */
const props = defineProps<{
  drawing: SequenceSheet
  worldKey: string
  links: CodeLinks
  spotlight: Spotlight | null
  external: ReadonlySet<string>
  beats: readonly WalkthroughBeat[]
  position: number
  onScenario: boolean
  chapters: readonly BeatChapter[]
  chapter: number
}>()

const emit = defineEmits<{ select: [key: string] }>()

const failures = computed<ReadonlySet<string>>(
  () => new Set(props.chapters.filter((chapter) => chapter.kind === 'failure').flatMap((chapter) => chapter.beats.flatMap((index) => keysOf(props.beats[index]!))))
)

function keysOf(beat: WalkthroughBeat): string[] {
  return beat.foldedReply === null ? [beat.key] : [beat.key, messageKey(beat.foldedReply)]
}

/** What the overlay at the foot of the canvas covers, kept clear when framing. */
const INSETS = { top: 24, right: 32, bottom: 64, left: 32 }
/** A chapter is never framed smaller than this: past it, the camera follows the step instead. */
const MIN_READABLE_SCALE = 0.75
const ZOOM_STEP = 1.25

const shared = useDiagramCamera()
const framing = ref<Framing>('chapter')

const beat = computed(() => (props.onScenario ? null : props.beats[props.position] ?? null))
const placedBeat = computed(() => (beat.value ? props.drawing.layout.messages.get(beat.value.message.number) ?? null : null))
const run = computed(() => props.chapters[props.chapter] ?? null)
const where = computed(() => {
  if (beat.value === null) return 'The whole sequence'
  const step = `step ${props.position + 1}`
  const title = run.value?.title
  return title ? `${title} · ${step}` : `Step ${props.position + 1} of ${props.beats.length}`
})

function boxesOf(keys: readonly string[]): Box[] {
  return keys.map((key) => elementBoxOf(props.drawing, key)).filter((box): box is Box => box !== null)
}

/** The chapter's messages, with the heads of who they run between when that still reads at a useful size. */
function chapterBox(): Box | null {
  const chapterBeats = (run.value?.beats ?? []).map((index) => props.beats[index]!)
  const messages = union(boxesOf(chapterBeats.map((candidate) => candidate.key)))
  if (messages === null) return null
  const heads = union([messages, ...boxesOf([...new Set(chapterBeats.flatMap((candidate) => [candidate.message.from, candidate.message.to]))])])
  return heads !== null && fitInside(heads, shared.viewport.value, INSETS).k >= MIN_READABLE_SCALE ? heads : messages
}

function framed(): Camera | null {
  const viewport = shared.viewport.value
  if (viewport.width === 0) return null
  const whole = framing.value === 'whole' || beat.value === null
  const box = (whole ? null : chapterBox()) ?? props.drawing.bounds
  const fitted = fitInside(box, viewport, INSETS)
  const beatBox = beat.value ? elementBoxOf(props.drawing, beat.value.key) : null
  if (whole || fitted.k >= MIN_READABLE_SCALE || beatBox === null) return fitted
  return centreOn({ ...fitted, k: MIN_READABLE_SCALE }, centre(beatBox), viewport)
}

function frame(animated: boolean): void {
  const target = framed()
  if (target === null) return
  if (animated) shared.animateTo(target)
  else shared.set(target)
}

function zoomBy(factor: number): void {
  const viewport = shared.viewport.value
  shared.animateTo(zoomAt(shared.camera.value, factor, { x: viewport.width / 2, y: viewport.height / 2 }))
}

function frameAs(next: Framing): void {
  framing.value = next
  frame(true)
}

watch(
  () => [props.position, props.onScenario, props.worldKey] as const,
  async () => {
    await nextTick()
    frame(true)
  }
)
watch(
  () => shared.viewport.value,
  (now, before) => frame(before !== undefined && before.width > 0 && now.width > 0),
  { immediate: true }
)

defineExpose({ frame: () => frame(true), zoomIn: () => zoomBy(ZOOM_STEP), zoomOut: () => zoomBy(1 / ZOOM_STEP), resetZoom: () => zoomBy(1 / shared.camera.value.k) })
</script>

<template>
  <section class="relative min-h-0 bg-canvas" aria-label="Supporting diagram" data-testid="walkthrough-stage">
    <DiagramViewport :world-key="worldKey">
      <SequenceDrawing :scene="drawing.scene" :layout="drawing.layout" :links="links" :spotlight="spotlight" :external="external" :failures="failures" @select="emit('select', $event)" />
      <WalkthroughPulse v-if="placedBeat && beat" :key="`${worldKey}:${beat.key}`" :placed="placedBeat" :motion="beat.motion" />
    </DiagramViewport>

    <div class="pointer-events-none absolute inset-x-2.5 bottom-2.5 flex items-end gap-2">
      <div class="glass pointer-events-auto flex h-10 min-w-0 items-center gap-1 rounded-card border border-border px-1 shadow-lift">
        <span class="min-w-0 truncate px-2 text-small text-text-muted" data-testid="stage-where">{{ where }}</span>
        <span class="h-[18px] w-px shrink-0 bg-border" aria-hidden="true" />
        <div class="flex shrink-0 items-center" role="radiogroup" aria-label="Frame">
          <button
            v-for="choice in ['chapter', 'whole'] as const"
            :key="choice"
            role="radio"
            :aria-checked="framing === choice"
            class="focus-ring h-8 rounded-control px-2.5 text-small transition-colors"
            :class="framing === choice ? 'bg-surface-raised text-text' : 'text-text-subtle hover:text-text'"
            :data-testid="`stage-frame-${choice}`"
            @click="frameAs(choice)"
          >
            {{ choice === 'chapter' ? 'Chapter' : 'Whole' }}
          </button>
        </div>
      </div>
      <span class="flex-1" />
      <div class="pointer-events-auto shrink-0">
        <DiagramToolbar query="" :scale="shared.camera.value.k" :searchable="false" @zoom-in="zoomBy(ZOOM_STEP)" @zoom-out="zoomBy(1 / ZOOM_STEP)" @reset-zoom="zoomBy(1 / shared.camera.value.k)" @fit="frame(true)" />
      </div>
    </div>
  </section>
</template>
