<script setup lang="ts">
import { computed } from 'vue'
import StepSeal from '@/features/steps/components/StepSeal.vue'
import ConnectionKindIcon from '@/features/connection/components/ConnectionKindIcon.vue'
import SessionProviderMark from '@/features/claude/components/SessionProviderMark.vue'
import { SESSION_PROVIDER_LABEL } from '@/features/claude/model/session-provider'
import { useConnectionsStore } from '@/features/connection/store/connections.store'
import type { Box } from '@/features/diagram/lib/viewport'
import type { TaskStep, TaskStepState } from '@/features/steps/model/task-step'
import type { StepSessionMark } from '@/features/flow/lib/session-marks'
import { passesOf, passesSummary, type PassKind } from '@/features/adherence/lib/adherence-figures'

/**
 * One step on the flow canvas: its number, seal and title and how many times the work has entered
 * it. The step the work stands on is lit. Dragged by its body to move it; its handle starts a route.
 * With more than one session, a ribbon marks the step that opens one and a chip and stripe the rest.
 * A step sent back shows a notch for each pass, and one the plan departed from carries a diamond.
 * In a plan with no routes it carries its state instead of visit counts, and no route handle.
 */
const props = defineProps<{
  step: TaskStep
  box: Box
  current: boolean
  selected: boolean
  /** A route being drawn would land here. */
  aimed?: boolean
  /** The step is being dragged, so it floats above the others. */
  dragging?: boolean
  /** The session the step runs in; null when the task has only one. */
  session?: StepSessionMark | null
  /** A departure is lit on the canvas and this step is not part of it. */
  dim?: boolean
  /** The task records a deviation from the plan on this step. */
  deviated?: boolean
  /** The plan has no routes: the node speaks of its state, not of visits, and draws no route handle. */
  sequential?: boolean
}>()

const emit = defineEmits<{
  select: []
  'move-start': [event: PointerEvent]
  'connect-start': [event: PointerEvent]
  nudge: [dx: number, dy: number]
}>()

const NUDGE = 8
const ARROWS: Record<string, readonly [number, number]> = {
  ArrowLeft: [-NUDGE, 0],
  ArrowRight: [NUDGE, 0],
  ArrowUp: [0, -NUDGE],
  ArrowDown: [0, NUDGE]
}

/** Alt with an arrow moves the step, so plain arrows keep scrolling the canvas. */
function nudge(event: KeyboardEvent): void {
  const delta = event.altKey ? ARROWS[event.key] : undefined
  if (!delta) return
  event.preventDefault()
  emit('nudge', delta[0], delta[1])
}

const connections = useConnectionsStore()
const connection = computed(() => (props.step.connectionId ? connections.connectionById(props.step.connectionId) : null))

const visits = computed(() => props.step.visits.length)
const spent = computed(() => props.step.maxVisits !== null && visits.value >= props.step.maxVisits)
const number = computed(() => String(props.step.position + 1).padStart(2, '0'))

const plateClass = computed(() => {
  if (props.current) return 'panel-gold'
  if (props.step.state === 'CLAIMED') return 'panel-gold-quiet'
  if (props.step.state === 'DONE') return 'border-border bg-surface opacity-75'
  return 'panel-slate'
})

const MOST_NOTCHES = 5
const passes = computed(() => (props.step.passes.length ? passesOf(props.step) : []))
const notches = computed(() => passes.value.slice(-MOST_NOTCHES))
const notchesHidden = computed(() => passes.value.length - notches.value.length)
const notchTone: Record<PassKind, string> = {
  'sent-back': 'flow-notch-sent-back',
  accepted: 'flow-notch-accepted',
  'in-hand': 'flow-notch-in-hand'
}

const SEQUENCE_STATE_WORDS: Record<TaskStepState, string> = {
  DRAFT: 'draft',
  OPEN: 'open',
  RUNNING: 'running now',
  CLAIMED: 'claimed, waiting for review',
  DONE: 'done'
}

const sequenceStateWords = computed(() =>
  props.current && props.step.state === 'OPEN' ? 'next to work' : SEQUENCE_STATE_WORDS[props.step.state]
)
const currentTag = computed(() => {
  if (!props.sequential) return 'here'
  return props.step.state === 'RUNNING' ? 'running' : 'next'
})
const settledTag = computed(() => {
  if (!props.sequential) return null
  return props.step.state === 'CLAIMED' ? 'claimed' : props.step.state === 'DONE' ? 'done' : null
})

const sessionRibbonText = computed(() => {
  if (!props.session) return ''
  const provider = props.session.provider ? `${SESSION_PROVIDER_LABEL[props.session.provider]} ` : ''
  return `Session ${props.session.number} · new ${provider}session`
})

const label = computed(() => {
  const stateWords = props.sequential ? sequenceStateWords.value : props.step.state.toLowerCase()
  const parts = [`Step ${props.step.position + 1}, ${props.step.title}`, stateWords]
  if (props.session) parts.push(props.session.description)
  if (props.current && !props.sequential) parts.push('the work stands here')
  if (props.step.passes.length) parts.push(passesSummary(props.step))
  if (props.deviated) parts.push('the plan departed from here')
  if (props.sequential) return parts.join(', ')
  parts.push(visits.value === 1 ? 'entered once' : `entered ${visits.value} times`)
  if (props.step.maxVisits !== null) parts.push(`at most ${props.step.maxVisits}`)
  return parts.join(', ')
})
</script>

<template>
  <div
    class="group/node flow-node absolute"
    :class="[dragging ? 'z-10' : 'z-[1]', dim && 'flow-node-dim']"
    :style="{ left: `${box.x}px`, top: `${box.y}px`, width: `${box.width}px`, height: `${box.height}px` }"
  >
    <button
      type="button"
      class="focus-ring relative flex size-full touch-none cursor-grab select-none flex-col justify-between rounded-card border px-3 py-2.5 text-left transition-[border-color,box-shadow] duration-(--motion-quick) active:cursor-grabbing"
      :class="[
        plateClass,
        selected && 'flow-node-selected',
        aimed && 'flow-node-aimed',
        dragging && 'flow-node-dragging'
      ]"
      :aria-label="label"
      :aria-pressed="selected"
      :aria-keyshortcuts="'Alt+ArrowUp Alt+ArrowDown Alt+ArrowLeft Alt+ArrowRight'"
      :style="session ? { '--session-accent': session.accent } : undefined"
      :data-current="current || undefined"
      :data-session="session?.number"
      data-testid="flow-node"
      :data-step-id="step.id"
      @click="$emit('select')"
      @pointerdown="emit('move-start', $event)"
      @keydown="nudge"
    >
      <span
        v-if="session"
        class="flow-session-stripe absolute inset-y-0 left-0 w-[3px]"
        aria-hidden="true"
        data-testid="flow-node-stripe"
      />
      <span
        v-if="session?.opens"
        class="flow-session-ribbon -mx-3 -mt-2.5 flex shrink-0 items-center gap-1.5 px-3 text-micro font-semibold"
        data-testid="flow-node-ribbon"
      >
        <SessionProviderMark
          v-if="session.provider"
          :provider="session.provider"
          :size="12"
          class="text-current!"
          data-testid="flow-node-provider"
        />
        <svg v-else viewBox="0 0 16 16" class="size-3 shrink-0" aria-hidden="true">
          <circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" stroke-width="1.5" />
          <path d="M6.6 5.4 10.6 8l-4 2.6Z" fill="currentColor" />
        </svg>
        <span class="truncate">{{ sessionRibbonText }}</span>
      </span>
      <span class="flex min-w-0 items-start gap-2">
        <span class="mt-px shrink-0 font-mono text-micro font-semibold tabular-nums text-text-subtle">{{
          number
        }}</span>
        <span class="line-clamp-2 min-w-0 flex-1 text-small font-medium leading-snug text-text">{{
          step.title
        }}</span>
        <span
          class="relative mt-px block size-[18px] shrink-0"
          :class="step.state === 'RUNNING' && 'step-node-running rounded-full'"
          aria-hidden="true"
        >
          <StepSeal :state="step.state" :next="current && step.state === 'OPEN'" />
        </span>
      </span>

      <span class="flex items-center gap-1.5 text-micro">
        <span
          v-if="session && !session.opens"
          class="flow-session-chip inline-flex items-center gap-1 font-mono font-semibold tabular-nums"
          data-testid="flow-node-session"
        >
          <SessionProviderMark v-if="session.provider" :provider="session.provider" :size="10" />
          <span>S{{ session.number }}</span>
        </span>
        <span v-if="current" class="flow-tag text-accent" data-testid="flow-node-current">{{ currentTag }}</span>
        <span
          v-if="notches.length"
          class="flex items-center gap-0.5"
          :title="passesSummary(step)"
          data-testid="flow-node-passes"
        >
          <span v-if="notchesHidden" class="font-mono text-micro text-text-subtle">+{{ notchesHidden }}</span>
          <i
            v-for="(kind, place) in notches"
            :key="place"
            class="flow-notch"
            :class="notchTone[kind]"
            :data-pass="kind"
          />
        </span>
        <svg
          v-if="deviated"
          viewBox="0 0 12 12"
          class="size-3 shrink-0 text-text-muted"
          role="img"
          aria-label="Deviation from the plan"
          data-testid="flow-node-deviation"
        >
          <title>The plan departed from here</title>
          <path d="M6 1.2 10.8 6 6 10.8 1.2 6Z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" />
        </svg>
        <span
          v-if="connection"
          class="flex min-w-0 items-center gap-1 font-mono text-text-muted"
          :title="`Reaches ${connection.title}`"
          data-testid="flow-node-connection"
        >
          <ConnectionKindIcon :kind="connection.kind" :size="11" />
          <span class="truncate">{{ connection.label }}</span>
        </span>
        <span
          v-if="settledTag"
          class="ml-auto font-mono text-text-subtle"
          data-testid="flow-node-settled"
        >
          {{ settledTag }}
        </span>
        <span
          v-else-if="!sequential"
          class="ml-auto font-mono tabular-nums"
          :class="spent ? 'text-danger' : visits > 1 ? 'text-accent' : 'text-text-subtle'"
          data-testid="flow-node-visits"
        >
          <template v-if="step.maxVisits !== null">×{{ visits }}/{{ step.maxVisits }}</template>
          <template v-else-if="visits > 0">×{{ visits }}</template>
          <template v-else>not reached</template>
        </span>
      </span>
    </button>

    <span
      v-if="!sequential"
      class="flow-handle absolute -bottom-2.5 left-1/2 grid size-5 -translate-x-1/2 touch-none cursor-crosshair place-items-center rounded-full border"
      :class="selected && 'flow-handle-shown'"
      title="Drag to another step, or to End, to add a route"
      aria-hidden="true"
      data-testid="flow-handle"
      @pointerdown.stop.prevent="emit('connect-start', $event)"
    >
      <svg viewBox="0 0 12 12" class="size-2.5">
        <path
          d="M6 1.5v9M2 7l4 3.5L10 7"
          fill="none"
          stroke="currentColor"
          stroke-width="1.6"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    </span>
  </div>
</template>

<style scoped>
.flow-node {
  transition: opacity var(--motion-quick) ease;
}

.flow-node-dim {
  opacity: 0.35;
}

.flow-notch {
  display: block;
  width: 5px;
  height: 12px;
  border-radius: 1px;
}

.flow-notch-sent-back {
  background: var(--color-warn);
}

.flow-notch-accepted {
  background: var(--color-safe);
}

.flow-notch-in-hand {
  background: var(--color-accent);
}

.flow-node-selected {
  box-shadow:
    0 0 0 2px var(--color-canvas),
    0 0 0 3.5px var(--color-anchor);
}

.flow-node-aimed {
  border-color: var(--color-anchor);
  box-shadow:
    0 0 0 2px var(--color-canvas),
    0 0 0 3.5px var(--color-anchor);
}

.flow-node-dragging {
  box-shadow: 0 10px 28px color-mix(in srgb, black 28%, transparent);
}

.flow-handle {
  border-color: var(--color-border-strong);
  background: var(--color-surface);
  color: var(--color-text-subtle);
  opacity: 0;
  transition:
    opacity var(--motion-quick) ease,
    color var(--motion-quick) ease,
    border-color var(--motion-quick) ease;
}

.group\/node:hover .flow-handle,
.group\/node:focus-within .flow-handle,
.flow-handle-shown {
  opacity: 1;
}

.flow-handle:hover {
  border-color: var(--color-anchor);
  color: var(--color-anchor-strong);
}

.flow-session-stripe {
  background: var(--session-accent);
  border-radius: calc(var(--radius-card) - 1px) 0 0 calc(var(--radius-card) - 1px);
}

.flow-session-ribbon {
  height: 22px;
  background: var(--session-accent);
  color: var(--color-canvas);
  border-radius: calc(var(--radius-card) - 1px) calc(var(--radius-card) - 1px) 0 0;
}

.flow-session-chip {
  border-radius: 9999px;
  border: 1px solid var(--session-accent);
  padding: 0 6px;
  line-height: 15px;
  color: var(--color-text-muted);
}

.flow-tag {
  border-radius: 9999px;
  border: 1px solid currentColor;
  padding: 0 6px;
  line-height: 15px;
  font-weight: 600;
  letter-spacing: 0.02em;
  opacity: 0.85;
}
</style>
