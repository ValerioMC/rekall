<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import DiagramDriftBar from '@/features/diagram/components/drift/DiagramDriftBar.vue'
import DriftChip from '@/features/diagram/components/drift/DriftChip.vue'
import WalkthroughCodePane from './WalkthroughCodePane.vue'
import WalkthroughOutline from './WalkthroughOutline.vue'
import WalkthroughSpine from './WalkthroughSpine.vue'
import WalkthroughStage from './WalkthroughStage.vue'
import WalkthroughTransport from './WalkthroughTransport.vue'
import { provideDiagramCamera } from '@/features/diagram/composables/useDiagramCamera'
import { useSheetDrawing } from '@/features/diagram/composables/useSheetDrawing'
import { useWalkthrough } from '@/features/diagram/composables/useWalkthrough'
import { STAGE_DEFAULT_PERCENT, useWorkbenchSplits, type WorkbenchSplit } from '@/features/diagram/composables/useWorkbenchSplits'
import { useModalGate } from '@/composables/useModalGate'
import { useNarrowerThan } from '@/composables/useNarrowerThan'
import { KIND_INFO } from '@/features/diagram/lib/kinds'
import { driftOnSheet, standingTone } from '@/features/diagram/lib/link-drift'
import { siblingSheets } from '@/features/diagram/lib/walkthrough/sibling-sheets'
import { beatIndexOf } from '@/features/diagram/lib/walkthrough/walkthrough-beats'
import type { Diagram, DiagramDrift } from '@/features/diagram/model/diagram'

/**
 * A walkthrough read as a developer reads it: the article (question, answer, rules, chapters) in
 * a narrow column, the supporting sequence above the live source in the rest of the screen, all
 * three moving together. Drift sits under the header with the action that answers it.
 */
const props = withDefaults(
  defineProps<{
    diagram: Diagram
    drift: DiagramDrift | null
    /** The anchors of the session reconciling this diagram now, or null. */
    reconcilingOn: string | null
    relinking: boolean
    relinkRefusal: string | null
    taskAnchor: string | null
    backLabel?: string
  }>(),
  { backLabel: 'Diagrams' }
)

const emit = defineEmits<{ back: []; canvas: []; remove: []; relink: []; reconcile: []; watch: [] }>()

/** Under this width the article keeps a fixed narrower column; under the next it sits above the diagram. */
const COMPACT_REM = 62.5
const STACKED_REM = 50

provideDiagramCamera()
const { isModalOpen } = useModalGate()
const root = ref<HTMLElement | null>(null)
const body = ref<HTMLElement | null>(null)
const stage = ref<InstanceType<typeof WalkthroughStage> | null>(null)
const outline = ref<InstanceType<typeof WalkthroughOutline> | null>(null)
const codePane = ref<InstanceType<typeof WalkthroughCodePane> | null>(null)
const keyboardStepping = ref(false)
const compact = useNarrowerThan(root, COMPACT_REM)
const stacked = useNarrowerThan(root, STACKED_REM)
const splits = useWorkbenchSplits(body)

const sheets = computed(() => props.diagram.sheets)
const sheetIndex = ref(firstPlayableSheet())
const sheet = computed(() => sheets.value[sheetIndex.value] ?? null)
const { drawing, failure, loading } = useSheetDrawing(sheet)
const sequence = computed(() => (drawing.value?.drawing === 'sequence' ? drawing.value : null))
const links = computed(() => sheet.value?.links ?? {})
const scenario = computed(() => props.diagram.scenario)
const explained = computed(() => props.diagram.explanation?.chapters ?? [])
const walk = useWalkthrough(sheets, sheetIndex, drawing, scenario, explained)

const sheetDrift = computed(() => driftOnSheet(props.drift, sheetIndex.value))
const since = computed(() => props.drift?.commitHash?.slice(0, 7) ?? null)
const tone = computed(() => standingTone(props.drift))
const labels = computed(() => new Map(sequence.value?.scene.participants.map((participant) => [participant.id, participant.label] as const) ?? []))
const trail = computed(() => walk.stack.value.map((frame) => frame.via ?? sheetLabel(frame.sheetIndex)))
const opensTitle = computed(() => {
  const target = walk.beat.value?.opens
  return target === null || target === undefined ? null : sheetLabel(target)
})
const siblings = computed(() => siblingSheets(props.diagram.explanation, sheets.value, sheetIndex.value))
const meta = computed(() => {
  const chapters = props.diagram.explanation?.chapters.filter((chapter) => chapter.kind === 'story').length ?? 0
  const steps = `${walk.beats.value.length} steps`
  return chapters > 0 ? `${chapters} chapters · ${steps}` : steps
})
const layoutStyle = computed(() => ({
  '--article-width': splits.articleWidth.value === null ? undefined : `${splits.articleWidth.value}px`,
  '--stage-share': `${splits.stageShare.value ?? STAGE_DEFAULT_PERCENT}%`
}))

/** The sheet the walkthrough is written on, else the first sequence. */
function firstPlayableSheet(): number {
  const written = props.diagram.sheets.findIndex((candidate) => candidate.walkthrough !== null)
  return written >= 0 ? written : Math.max(0, props.diagram.sheets.findIndex((candidate) => candidate.kind === 'sequence'))
}

function sheetLabel(index: number): string {
  const named = props.diagram.sheets[index]
  return named ? named.title ?? KIND_INFO[named.kind].label : `Sheet ${index + 1}`
}

function selectOnStage(key: string): void {
  walk.goTo(beatIndexOf(walk.beats.value, key))
}

watch(
  () => props.diagram.id,
  () => {
    sheetIndex.value = firstPlayableSheet()
  }
)

/** Keys of the canvas and the workbench itself; the walkthrough's own keys come first. */
function workbenchAction(key: string): (() => void) | null {
  const actions: Record<string, () => void> = {
    '+': () => stage.value?.zoomIn(),
    '=': () => stage.value?.zoomIn(),
    '-': () => stage.value?.zoomOut(),
    '0': () => stage.value?.resetZoom(),
    f: () => stage.value?.frame(),
    d: () => emit('canvas'),
    '/': () => outline.value?.focusSearch(),
    Backspace: () => emit('back')
  }
  return actions[key] ?? null
}

/** A focused button keeps Space and Enter, a field its typing, and a focused divider its arrow keys. */
function ignores(event: KeyboardEvent): boolean {
  if (isModalOpen.value > 0 || event.metaKey || event.ctrlKey || event.altKey) return true
  const target = event.target instanceof HTMLElement ? event.target : null
  if (target === null) return false
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable) return true
  if (target.closest('[role="separator"]')) return true
  return target.closest('button, [role="button"]') !== null && (event.key === ' ' || event.key === 'Enter')
}

function onKeydown(event: KeyboardEvent): void {
  if (ignores(event)) return
  const step = walk.keyAction(event.key)
  const action = step ?? workbenchAction(event.key)
  if (!action) return
  event.preventDefault()
  if (step) keyboardStepping.value = true
  action()
  if (step) void nextTick(() => (keyboardStepping.value = false))
}

function startSplit(split: WorkbenchSplit, event: PointerEvent): void {
  splits.start(split, event)
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <section ref="root" class="flex min-h-0 min-w-0 flex-1 flex-col" aria-label="Walkthrough" data-testid="walkthrough-workbench">
    <header class="flex min-h-12 shrink-0 flex-wrap items-center gap-2.5 border-b border-border px-4 py-1.5">
      <button
        class="focus-ring inline-flex h-7 shrink-0 items-center gap-1.5 rounded-control pl-1.5 pr-2 text-small text-text-muted transition-colors hover:bg-surface-raised hover:text-text"
        :title="`${backLabel} (Backspace)`"
        data-testid="diagram-back"
        @click="emit('back')"
      >
        <svg viewBox="0 0 16 16" class="size-4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3.5 5.5 8l4.5 4.5" /></svg>
        {{ backLabel }}
      </button>
      <h2 class="min-w-0 truncate text-title font-semibold text-text">{{ diagram.title }}</h2>
      <span class="whitespace-nowrap text-small text-text-subtle" data-testid="workbench-meta">{{ meta }}</span>
      <span v-if="taskAnchor" class="anchor-chip px-1.5 py-0.5 text-caption">{{ taskAnchor }}</span>
      <DriftChip :tone="tone" :reconciling="reconcilingOn !== null" :unverified="drift?.status === 'UNVERIFIED'" />
      <span class="flex-1" />
      <div class="flex items-center gap-0.5 rounded-control border border-border p-0.5" role="radiogroup" aria-label="View">
        <button role="radio" aria-checked="true" class="focus-ring h-7 rounded-key bg-surface-raised px-2.5 text-small text-text">Walkthrough</button>
        <button role="radio" aria-checked="false" class="focus-ring inline-flex h-7 items-center gap-1.5 rounded-key px-2.5 text-small text-text-subtle transition-colors hover:text-text" data-testid="workbench-canvas" @click="emit('canvas')">
          Diagram canvas <kbd>D</kbd>
        </button>
      </div>
      <button
        class="focus-ring grid size-7 shrink-0 place-items-center rounded-control text-text-subtle transition-colors hover:bg-danger-soft hover:text-danger"
        aria-label="Delete this diagram"
        title="Delete this diagram"
        data-testid="diagram-delete"
        @click="emit('remove')"
      >
        <svg viewBox="0 0 16 16" class="size-3.5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5" /></svg>
      </button>
    </header>

    <DiagramDriftBar
      :drift="drift"
      :outdated-format="diagram.explanation === null"
      :reconciling-on="reconcilingOn"
      :relinking="relinking"
      :refusal="relinkRefusal"
      @relink="emit('relink')"
      @reconcile="emit('reconcile')"
      @watch="emit('watch')"
    />

    <div
      ref="body"
      class="workbench-body"
      :class="{ 'is-compact': compact, 'is-stacked': stacked, 'is-resizing': splits.held.value !== null }"
      :style="layoutStyle"
      @pointermove="splits.move"
      @pointerup="splits.finish"
      @pointercancel="splits.finish"
    >
      <div class="workbench-article flex min-h-0 flex-col border-r border-border" data-pane="article">
        <WalkthroughOutline
          ref="outline"
          :chapters="walk.chapters.value"
          :chapter="walk.chapter.value"
          :beats="walk.beats.value"
          :links="links"
          :depth="walk.stack.value.length"
          @go="walk.goTo"
          @leave="walk.backTo(0)"
        />
        <WalkthroughSpine
          :diagram="diagram"
          :sheet-index="sheetIndex"
          :beats="walk.beats.value"
          :chapters="walk.chapters.value"
          :position="walk.position.value"
          :on-scenario="walk.onScenario.value"
          :keyboard-stepping="keyboardStepping"
          :links="links"
          :drift="sheetDrift"
          :labels="labels"
          :external="walk.external.value"
          :opens-title="opensTitle"
          :asked-on="taskAnchor"
          :siblings="walk.stack.value.length > 1 ? siblings : []"
          @go="walk.goTo"
          @switch-sheet="walk.switchSheet"
          @open-file="codePane?.openFile($event)"
          @step-into="walk.stepInto"
          @reconcile="emit('reconcile')"
        />
        <WalkthroughTransport
          :position="walk.position.value"
          :count="walk.beats.value.length"
          :playing="walk.playing.value"
          :on-scenario="walk.onScenario.value"
          :trail="trail"
          @previous="walk.previous"
          @next="walk.next"
          @toggle="walk.toggle"
          @back-to="walk.backTo"
        />
      </div>

      <WalkthroughStage
        v-if="sequence"
        ref="stage"
        class="workbench-stage border-b border-border"
        :drawing="sequence"
        :world-key="`${diagram.id}:${sheetIndex}`"
        :links="links"
        :spotlight="walk.spotlight.value"
        :external="walk.external.value"
        :beats="walk.beats.value"
        :position="walk.position.value"
        :on-scenario="walk.onScenario.value"
        :chapters="walk.chapters.value"
        :chapter="walk.chapter.value"
        @select="selectOnStage"
      />
      <div v-else class="workbench-stage grid place-items-center border-b border-border bg-canvas p-6" :role="failure ? 'alert' : 'status'" :aria-busy="loading">
        <p v-if="failure" class="max-w-[480px] text-small text-text-muted">Mermaid could not read this sheet. {{ failure }}</p>
        <span v-else class="skeleton h-32 w-[min(420px,70%)] rounded-card" />
      </div>

      <WalkthroughCodePane
        ref="codePane"
        :keyboard-stepping="keyboardStepping"
        class="workbench-code"
        :diagram-id="diagram.id"
        :beats="walk.beats.value"
        :position="walk.position.value"
        :on-scenario="walk.onScenario.value"
        :links="links"
        :drift="sheetDrift"
        :since="since"
        @walk="walk.goTo"
      />

      <template v-if="!stacked">
        <div
          class="split split-article"
          :class="{ 'is-held': splits.held.value === 'article' }"
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize the article"
          tabindex="0"
          @pointerdown="startSplit('article', $event)"
          @keydown="splits.nudge('article', $event)"
        />
        <div
          class="split split-stage"
          :class="{ 'is-held': splits.held.value === 'stage' }"
          role="separator"
          aria-orientation="horizontal"
          aria-label="Resize the diagram and the code"
          tabindex="0"
          @pointerdown="startSplit('stage', $event)"
          @keydown="splits.nudge('stage', $event)"
        />
      </template>
    </div>
  </section>
</template>

<style scoped>
.workbench-body {
  --article-width: clamp(380px, 30%, 500px);
  position: relative;
  display: grid;
  flex: 1;
  min-height: 0;
  grid-template-columns: var(--article-width) minmax(0, 1fr);
  grid-template-rows: var(--stage-share) minmax(0, 1fr);
  grid-template-areas:
    'article stage'
    'article code';
}

.workbench-body.is-compact {
  --article-width: 340px;
}

.workbench-body.is-stacked {
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: minmax(0, 42%) minmax(0, 30%) minmax(0, 1fr);
  grid-template-areas:
    'article'
    'stage'
    'code';
}

.is-stacked .workbench-article {
  border-right: 0;
  border-bottom: 1px solid var(--color-border);
}

.workbench-article {
  grid-area: article;
}

.workbench-stage {
  grid-area: stage;
}

.workbench-code {
  grid-area: code;
}

.is-resizing,
.is-resizing * {
  user-select: none;
}

/* A divider is a hairline that thickens to the accent while it is held. */
.split {
  position: absolute;
  z-index: 5;
  display: grid;
  place-items: center;
}

.split::after {
  content: '';
  border-radius: 2px;
  transition: background-color var(--motion-quick) ease;
}

.split-article {
  top: 0;
  bottom: 0;
  left: calc(var(--article-width) - 4px);
  width: 8px;
  cursor: col-resize;
}

.split-article::after {
  width: 2px;
  height: 100%;
}

.split-stage {
  left: var(--article-width);
  right: 0;
  top: calc(var(--stage-share) - 4px);
  height: 8px;
  cursor: row-resize;
}

.split-stage::after {
  width: 100%;
  height: 2px;
}

@media (hover: hover) and (pointer: fine) {
  .split:hover::after {
    background: var(--color-border-field);
  }
}

.split:focus-visible::after,
.split.is-held::after {
  background: var(--color-accent);
}
</style>
