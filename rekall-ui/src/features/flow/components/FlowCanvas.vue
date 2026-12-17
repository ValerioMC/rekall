<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { preferredProvider } from '@/common/config/session-launch'
import { useBackgroundPan } from '@/composables/useBackgroundPan'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import type { SessionProvider } from '@/features/claude/model/session-provider'
import { smoothPath } from '@/features/diagram/lib/edge-path'
import type { Point } from '@/features/diagram/lib/viewport'
import { layoutFlow, placeSteps, type FlowLayout, type PlacedRoute } from '@/features/flow/lib/flow-layout'
import { FLOW_END, type RouteTarget } from '@/features/flow/lib/route-target'
import { pillBox, placeGates } from '@/features/flow/lib/route-gate'
import { loopRegions } from '@/features/flow/lib/loop-regions'
import {
  routeSessionMark,
  sessionMarkOf,
  type RouteSessionMark
} from '@/features/flow/lib/session-marks'
import { sessionBounds, sessionRegions } from '@/features/flow/lib/session-regions'
import type { StepFlow } from '@/features/flow/lib/step-flow'
import { useFlowDrag } from '@/features/flow/composables/useFlowDrag'
import { useFlowCamera } from '@/features/flow/composables/useFlowCamera'
import { isCanvasBackground } from '@/features/flow/composables/useFlowPan'
import type { StepLink } from '@/features/steps/model/task-step'
import type { StepLinkId, TaskStepId } from '@/model/branded'
import FlowNode from './FlowNode.vue'
import FlowLoopRegion from './FlowLoopRegion.vue'
import FlowSessionBar from './FlowSessionBar.vue'
import FlowSessionRegion from './FlowSessionRegion.vue'
import FlowTerminal from './FlowTerminal.vue'
import FlowZoomControls from './FlowZoomControls.vue'

/**
 * The flow drawn as a graph: Start, the steps laid out by dagre and End, with the routes between
 * them labelled by outcome. Walked routes are solid, routes not yet taken sit on a soft track,
 * and the route the work last came in by is heavier, lit and carries a light
 * running toward the step it stands on. Steps drag to where the person
 * wants them; the handle under a step draws a route to another step or to End. A press on the empty
 * canvas pans the graph. It opens fitted to the canvas, and zooming holds until Fit is pressed.
 * A plan with no routes is drawn as one forward path from Start through each step to End.
 * A route that sent the work back to a step it had entered is drawn as a return: warn, heavier for
 * each lap, with the steps it runs between held in a plate that counts the returns. A departure
 * lit from the plan bar keeps its steps and routes at full strength and quiets the rest.
 */
const props = defineProps<{
  flow: StepFlow
  selectedId: TaskStepId | null
  /** Steps a departure from the plan bar lights; null when none is lit. */
  lit?: ReadonlySet<TaskStepId> | null
  /** Steps that carry a deviation from the plan. */
  deviated?: ReadonlySet<TaskStepId>
}>()

const emit = defineEmits<{
  select: [id: TaskStepId | null]
  place: [id: TaskStepId, at: Point]
  connect: [from: TaskStepId, to: RouteTarget]
  tidy: []
}>()

const base = computed(() => layoutFlow(props.flow.steps, new Map(), true, 'drawn'))
const savedPlaces = computed(() => {
  const places = new Map<TaskStepId, Point>()
  for (const step of props.flow.steps) {
    if (step.flowX !== null && step.flowY !== null) places.set(step.id, { x: step.flowX, y: step.flowY })
  }
  return places
})

const surface = ref<HTMLElement | null>(null)
const host = ref<HTMLElement | null>(null)
const drag = useFlowDrag<TaskStepId>({
  surface,
  scale: () => camera.value.k,
  boxes: () => layout.value.nodes,
  endBox: () => layout.value.end,
  place: async (id, at) => emit('place', id, at),
  connect: (from, to) => emit('connect', from, to),
  select: selectStep
})

const terminals = useTerminalStore()
const fallbackProvider = computed<SessionProvider>(() => {
  const taskId = props.flow.steps[0]?.taskId ?? null
  return terminals.terminalForTask(taskId)?.provider ?? preferredProvider()
})
const layout = computed((): FlowLayout => placeSteps(base.value, new Map([...savedPlaces.value, ...drag.live.value])))
const linkById = computed(() => {
  const all = new Map<StepLinkId, StepLink>()
  for (const step of props.flow.steps) for (const link of step.links) all.set(link.id, link)
  return all
})
const routeMarks = computed(() => {
  const marks = new Map<string, RouteSessionMark>()
  for (const placed of layout.value.routes) {
    const link = placed.linkId ? linkById.value.get(placed.linkId) : undefined
    const mark = link ? routeSessionMark(link, props.flow, fallbackProvider.value) : null
    if (mark) marks.set(placed.key, mark)
  }
  return marks
})
const gates = computed(() => {
  const asked = layout.value.routes.flatMap((placed) => {
    const mark = routeMarks.value.get(placed.key)
    return mark?.kind === 'gate' ? [{ placed, mark }] : []
  })
  const obstacles = [
    ...layout.value.nodes.values(),
    ...labelled.value.flatMap((placed) => {
      const outcome = placed.linkId ? linkById.value.get(placed.linkId)?.outcome : undefined
      return outcome ? [pillBox(placed.labelAt, outcome)] : []
    })
  ]
  const spots = placeGates(
    asked.map(({ placed, mark }) => ({ key: placed.key, points: placed.points, label: mark.label })),
    obstacles
  )
  return asked.map(({ placed, mark }) => ({ key: placed.key, at: spots.get(placed.key)!, mark }))
})
const labelled = computed(() => layout.value.routes.filter((placed) => placed.kind === 'route'))
const tidyable = computed(() => savedPlaces.value.size > 0)

function isWalked(placed: PlacedRoute): boolean {
  if (placed.kind === 'entry') return props.flow.trail.length > 0
  if (placed.kind === 'exit') return props.flow.endedFromId === placed.from
  return placed.linkId !== null && props.flow.walked.has(placed.linkId)
}

function isLive(placed: PlacedRoute): boolean {
  if (placed.kind === 'exit') return props.flow.endedFromId === placed.from
  if (placed.kind === 'entry') return false
  return placed.linkId !== null && placed.linkId === props.flow.lastRouteId
}

function lapsOf(placed: PlacedRoute): number {
  return placed.linkId === null ? 0 : (props.flow.laps.get(placed.linkId) ?? 0)
}

function isReturn(placed: PlacedRoute): boolean {
  return lapsOf(placed) > 0
}

function routeWidth(placed: PlacedRoute): number {
  const MOST_EXTRA_LAPS = 3
  return isReturn(placed) ? 2.5 + Math.min(lapsOf(placed) - 1, MOST_EXTRA_LAPS) * 0.75 : 2.5
}

const hoveredSession = ref<number | null>(null)
const pinnedSession = ref<number | null>(null)

watch(
  () => props.flow.sessionCount,
  (count) => {
    if (pinnedSession.value !== null && pinnedSession.value > count) pinnedSession.value = null
  }
)

const activeSession = computed(() => hoveredSession.value ?? pinnedSession.value)
const sessionPlates = computed(() => sessionRegions(props.flow, layout.value, fallbackProvider.value))

const effectiveLit = computed((): ReadonlySet<TaskStepId> | null => {
  if (props.lit) return props.lit
  if (activeSession.value === null || props.flow.sessionCount < 2) return null
  const session = props.flow.sessions[activeSession.value - 1]
  return session ? new Set(session.steps.map((step) => step.id)) : null
})

function isQuiet(placed: PlacedRoute): boolean {
  if (!effectiveLit.value) return false
  return !(effectiveLit.value.has(placed.from as TaskStepId) && effectiveLit.value.has(placed.to as TaskStepId))
}

function isGateQuiet(key: string): boolean {
  if (!effectiveLit.value) return false
  const placed = layout.value.routes.find((route) => route.key === key)
  return placed ? isQuiet(placed) : false
}

function isSessionQuiet(sessionNumber: number): boolean {
  if (props.lit) {
    const session = props.flow.sessions[sessionNumber - 1]
    return !session?.steps.some((step) => props.lit!.has(step.id))
  }
  return activeSession.value !== null && props.flow.sessionCount >= 2 && activeSession.value !== sessionNumber
}

function pickSession(sessionNumber: number): void {
  const bounds = sessionBounds(sessionPlates.value, sessionNumber)
  if (props.flow.sessionCount < 2) {
    if (bounds) focusBox(bounds)
    return
  }
  if (pinnedSession.value === sessionNumber) {
    pinnedSession.value = null
    fit()
    return
  }
  pinnedSession.value = sessionNumber
  if (bounds) focusBox(bounds)
}

const regions = computed(() => loopRegions(layout.value, props.flow.laps))

function isPending(placed: PlacedRoute): boolean {
  return !isLive(placed) && !isWalked(placed)
}

function routeClass(placed: PlacedRoute): string {
  if (isLive(placed)) return 'flow-route-live'
  if (isWalked(placed)) return 'flow-route-walked'
  return 'flow-route-pending'
}

const ROUTE_END_INSET = 15
const routePaths = computed(
  () => new Map(layout.value.routes.map((placed) => [placed.key, smoothPath(placed.points, ROUTE_END_INSET)]))
)

function touchesSelection(placed: PlacedRoute): boolean {
  return placed.from === props.selectedId || placed.to === props.selectedId
}

/** Each arrowhead is its own marker, because a marker cannot take the colour of the path that uses it. */
type ArrowKind = 'pending' | 'walked' | 'live' | 'focus' | 'return'
const arrowKinds: readonly ArrowKind[] = ['pending', 'walked', 'live', 'focus', 'return']

function arrowKind(placed: PlacedRoute): ArrowKind {
  if (touchesSelection(placed)) return 'focus'
  if (isReturn(placed)) return 'return'
  if (isLive(placed)) return 'live'
  return isWalked(placed) ? 'walked' : 'pending'
}

/** The path the pointer draws from the handle of the step a route leaves. */
const pendingPath = computed(() => {
  const connecting = drag.connecting.value
  const from = connecting ? layout.value.nodes.get(connecting.from) : undefined
  if (!connecting || !from) return ''
  const start = { x: from.x + from.width / 2, y: from.y + from.height }
  const end = connecting.over === null ? connecting.at : snapPoint(connecting.over)
  return `M${start.x},${start.y}L${end.x},${end.y}`
})

function snapPoint(target: RouteTarget): Point {
  const box = target === FLOW_END ? layout.value.end : layout.value.nodes.get(target)!
  return { x: box.x + box.width / 2, y: box.y }
}

const ZOOM_STEP = 1.2
const GRID_SIZE = 26
const { camera, pan, zoomBy, fit, focusBox, hold, stop, reveal, panOnWheel, panOnArrow } = useFlowCamera(host, layout)
const { activePointer, start, move, finish, cancel } = useBackgroundPan({
  isBackground: (target) => host.value !== null && isCanvasBackground(target, host.value, surface.value),
  pan,
  clear: clearSelection
})

const gridStyle = computed(() => {
  const { x, y, k } = camera.value
  const tile = GRID_SIZE * k
  return { backgroundPosition: `${x}px ${y}px`, backgroundSize: `${tile}px ${tile}px` }
})
const transform = computed(() => {
  const { x, y, k } = camera.value
  return `translate(${x}px, ${y}px) scale(${k})`
})
const percent = computed(() => Math.round(camera.value.k * 100))

function clearSelection(): void {
  if (props.selectedId !== null) hold()
  emit('select', null)
}

function selectStep(id: TaskStepId): void {
  stop()
  if (props.selectedId === null) hold()
  emit('select', id)
}

function revealCurrent(): void {
  const box = props.flow.activeId ? layout.value.nodes.get(props.flow.activeId) : undefined
  if (box) reveal(box)
}

function revealFocusedStep(event: FocusEvent): void {
  const target = event.target
  if (!(target instanceof HTMLElement) || !target.matches('[data-step-id]:focus-visible')) return
  const step = props.flow.steps.find((candidate) => candidate.id === target.dataset.stepId)
  const box = step ? layout.value.nodes.get(step.id) : undefined
  if (!box) return
  stop()
  reveal(box)
}

watch(() => props.flow.activeId, revealCurrent, { flush: 'post' })
onMounted(revealCurrent)
</script>

<template>
  <div class="relative min-h-0 min-w-0 flex-1">
    <div class="pointer-events-none absolute left-3 top-3 z-20 flex max-w-[calc(100%-13.5rem)] flex-wrap items-center gap-2">
      <div class="pointer-events-auto contents">
        <slot name="top-left" />
        <FlowSessionBar
          :flow="flow"
          :fallback-provider="fallbackProvider"
          :pinned-session="pinnedSession"
          @hover="(number) => (hoveredSession = number)"
          @pick="pickSession"
        />
      </div>
    </div>
    <FlowZoomControls
      class="absolute right-3 top-3 z-20"
      :percent="percent"
      :tidyable="tidyable"
      @tidy="emit('tidy')"
      @zoom-out="zoomBy(1 / ZOOM_STEP)"
      @zoom-in="zoomBy(ZOOM_STEP)"
      @fit="fit"
    />
    <div
      ref="host"
      class="texture-dots relative size-full touch-none select-none overflow-clip transition-none focus-ring"
      :class="activePointer ? 'cursor-grabbing' : 'cursor-grab'"
      :style="gridStyle"
      role="group"
      aria-label="Step flow diagram"
      tabindex="0"
      data-testid="flow-canvas"
      @wheel="panOnWheel"
      @keydown="panOnArrow"
      @focusin="revealFocusedStep"
      @pointerdown.capture="$event.button === 0 && stop()"
      @pointerdown="start"
      @pointermove="move"
      @pointerup="finish"
      @pointercancel="cancel"
      @lostpointercapture="cancel"
    >
      <div
        ref="surface"
        class="absolute left-0 top-0 origin-top-left transition-none"
        :style="{ width: `${layout.width}px`, height: `${layout.height}px`, transform }"
      >
        <FlowSessionRegion
          v-for="region in sessionPlates"
          :key="region.key"
          :region="region"
          :focused="activeSession === region.sessionNumber"
          :quiet="isSessionQuiet(region.sessionNumber)"
        />
        <FlowLoopRegion
          v-for="region in regions"
          :key="region.key"
          :region="region"
          :quiet="effectiveLit !== null && !region.steps.every((id) => effectiveLit!.has(id))"
        />
        <svg
          class="pointer-events-none absolute inset-0 overflow-visible"
          :width="layout.width"
          :height="layout.height"
          aria-hidden="true"
        >
          <defs>
            <marker
              v-for="kind in arrowKinds"
              :id="`flow-arrow-${kind}`"
              :key="kind"
              viewBox="-10 -5 10 10"
              refX="-6.4"
              refY="0"
              :markerWidth="kind === 'live' ? 17 : 14"
              :markerHeight="kind === 'live' ? 17 : 14"
              markerUnits="userSpaceOnUse"
              orient="auto"
            >
              <path d="M0,0L-8.5,-4.4L-6.4,0L-8.5,4.4Z" :class="`flow-arrowhead flow-arrowhead-${kind}`" />
            </marker>
          </defs>
          <g
            v-for="placed in layout.routes"
            :key="placed.key"
            :class="[
              routeClass(placed),
              touchesSelection(placed) && 'flow-route-focus',
              isReturn(placed) && 'flow-route-return',
              isQuiet(placed) && 'flow-route-quiet',
              routeMarks.get(placed.key)?.kind === 'shared' && 'flow-route-shared'
            ]"
            :style="{ '--session-accent': routeMarks.get(placed.key)?.accent, '--lap-width': routeWidth(placed) }"
          >
            <path v-if="isPending(placed)" class="flow-route-track" :d="routePaths.get(placed.key)" />
            <path
              :id="`flow-route-${placed.key}`"
              class="flow-route"
              :d="routePaths.get(placed.key)"
              :marker-end="`url(#flow-arrow-${arrowKind(placed)})`"
            >
              <title v-if="routeMarks.get(placed.key)?.kind === 'shared'">{{ routeMarks.get(placed.key)!.description }}</title>
            </path>
            <path v-if="isLive(placed)" class="flow-route-run" :d="routePaths.get(placed.key)" />
          </g>
          <path
            v-if="pendingPath"
            :d="pendingPath"
            class="flow-pending"
            marker-end="url(#flow-arrow-focus)"
          />
        </svg>

        <span
          v-for="placed in labelled"
          :key="`label-${placed.key}`"
          class="flow-outcome pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
          :class="[
            routeClass(placed),
            touchesSelection(placed) && 'flow-route-focus',
            isReturn(placed) && 'flow-route-return',
            isQuiet(placed) && 'flow-route-quiet'
          ]"
          :style="{ left: `${placed.labelAt.x}px`, top: `${placed.labelAt.y}px` }"
          data-testid="flow-outcome"
        >
          {{ placed.linkId ? linkById.get(placed.linkId)?.outcome : '' }}
        </span>

        <span
          v-for="gate in gates"
          :key="`gate-${gate.key}`"
          class="flow-gate pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
          :class="isGateQuiet(gate.key) && 'flow-route-quiet'"
          :style="{ left: `${gate.at.x}px`, top: `${gate.at.y}px`, '--session-accent': gate.mark.accent }"
          role="img"
          :aria-label="gate.mark.description"
          data-testid="flow-gate"
        >
          <svg viewBox="0 0 16 16" class="size-3 shrink-0" aria-hidden="true">
            <path
              d="M8 1.5 13.6 4.75v6.5L8 14.5l-5.6-3.25v-6.5Z"
              fill="var(--session-accent)"
              stroke="var(--session-accent)"
              stroke-width="1"
              stroke-linejoin="round"
            />
            <path v-if="gate.mark.opens" d="M6.6 5.6 10.4 8l-3.8 2.4Z" fill="var(--color-canvas)" />
            <path
              v-else
              d="M5.4 8h5M8.6 5.8 10.8 8l-2.2 2.2"
              fill="none"
              stroke="var(--color-canvas)"
              stroke-width="1.4"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
          {{ gate.mark.label }}
        </span>

        <FlowTerminal kind="start" :box="layout.start" :reached="flow.trail.length > 0" />
        <FlowTerminal
          kind="end"
          :box="layout.end"
          :reached="flow.finished"
          :aimed="drag.connecting.value?.over === FLOW_END"
        />

        <FlowNode
          v-for="step in flow.steps"
          :key="step.id"
          :step="step"
          :box="layout.nodes.get(step.id)!"
          :current="step.id === flow.activeId"
          :sequential="!flow.isFlow"
          :selected="step.id === selectedId"
          :aimed="drag.connecting.value?.over === step.id"
          :dragging="drag.live.value.has(step.id)"
          :session="sessionMarkOf(flow, step.id, fallbackProvider)"
          :dim="effectiveLit !== null && !effectiveLit.has(step.id)"
          :deviated="deviated?.has(step.id)"
          @select="selectStep(step.id)"
          @move-start="drag.startMove(step.id, $event)"
          @connect-start="drag.startConnect(step.id, $event)"
          @nudge="(dx, dy) => drag.nudge(step.id, dx, dy)"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.flow-route {
  fill: none;
  stroke-width: 2.5;
  stroke-linecap: round;
  stroke-linejoin: round;
  transition:
    stroke var(--motion-quick) ease,
    stroke-width var(--motion-quick) ease,
    opacity var(--motion-quick) ease;
}

.flow-route-track {
  fill: none;
  stroke: color-mix(in srgb, var(--color-border-field) 24%, transparent);
  stroke-width: 9;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.flow-route-pending .flow-route {
  stroke: var(--color-border-field);
}

.flow-route-walked .flow-route {
  stroke: var(--color-accent);
}

.flow-route-live .flow-route {
  stroke: var(--color-accent);
  stroke-width: 3.5;
  filter: drop-shadow(0 0 4px color-mix(in srgb, var(--color-accent) 60%, transparent));
}

.flow-route-shared .flow-route {
  pointer-events: stroke;
}

.flow-route-shared.flow-route-pending .flow-route {
  stroke: color-mix(in srgb, var(--session-accent) 60%, var(--color-border-field));
}

.flow-route-return .flow-route {
  stroke: var(--color-danger);
  stroke-width: var(--lap-width);
  filter: none;
}

.flow-route-quiet {
  opacity: 0.2;
}

.flow-route-focus .flow-route {
  stroke: var(--color-anchor);
}

.flow-route-focus .flow-route-track {
  stroke: var(--color-anchor-soft);
}

.flow-route-run {
  fill: none;
  stroke: var(--color-accent-strong);
  stroke-width: 2;
  stroke-linecap: round;
  stroke-dasharray: 4 12;
  animation: flow-run 0.9s linear infinite;
}

@keyframes flow-run {
  to {
    stroke-dashoffset: -16;
  }
}

:root[data-motion='reduced'] .flow-route-run {
  display: none;
}

.flow-arrowhead {
  fill: var(--color-border-field);
}

.flow-arrowhead-walked,
.flow-arrowhead-live {
  fill: var(--color-accent);
}

.flow-arrowhead-focus {
  fill: var(--color-anchor);
}

.flow-arrowhead-return {
  fill: var(--color-danger);
}

.flow-pending {
  fill: none;
  stroke: var(--color-anchor);
  stroke-width: 1.75;
  stroke-dasharray: 5 4;
}

.flow-outcome {
  z-index: 2;
  border-radius: 9999px;
  border: 1px solid var(--color-border-strong);
  background: var(--color-surface);
  padding: 1px 8px;
  font-family: var(--font-mono);
  font-size: var(--text-caption);
  line-height: 18px;
  color: var(--color-text-muted);
  white-space: nowrap;
}

.flow-gate {
  z-index: 3;
  display: flex;
  align-items: center;
  gap: 5px;
  border-radius: 9999px;
  border: 1.5px solid var(--session-accent);
  background: var(--color-surface-raised);
  padding: 1px 9px 1px 6px;
  font-family: var(--font-mono);
  font-size: var(--text-caption);
  font-weight: 600;
  line-height: 18px;
  color: var(--color-text);
  white-space: nowrap;
}

.flow-outcome.flow-route-walked,
.flow-outcome.flow-route-live {
  border-color: color-mix(in srgb, var(--color-accent) 45%, transparent);
  color: var(--color-accent-strong);
}

.flow-outcome.flow-route-return {
  border-color: color-mix(in srgb, var(--color-danger) 55%, transparent);
  color: var(--color-danger);
}

.flow-outcome.flow-route-quiet {
  opacity: 0.35;
}

.flow-outcome.flow-route-focus {
  border-color: var(--color-anchor-line);
  color: var(--color-anchor-strong);
}
</style>
