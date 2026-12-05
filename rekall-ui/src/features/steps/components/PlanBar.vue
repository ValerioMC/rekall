<script setup lang="ts">
import { computed, ref, toRef, watch } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import PlanTube from '@/components/ui/PlanTube.vue'
import SegmentedControl, { type SegmentOption } from '@/components/ui/SegmentedControl.vue'
import { useDismissable } from '@/composables/useDismissable'
import PlanAdherenceFigures from '@/features/adherence/components/PlanAdherenceFigures.vue'
import { useTaskAdherence } from '@/features/adherence/composables/useTaskAdherence'
import { spentBudgets } from '@/features/adherence/lib/adherence-figures'
import type { LoopEmphasis } from '@/features/flow/lib/loop-emphasis'
import { planSummary, type PlanSummaryCounts } from '@/features/steps/lib/plan-summary'
import type { TaskStep } from '@/features/steps/model/task-step'
import type { TaskId } from '@/model/branded'

/**
 * One row over the plan, whichever view is open: the tube and who has to act, the adherence
 * figures as a line that opens the full panel over the workspace, and the keys that narrow
 * the steps (hide the done ones, jump to the next claim, list or flow). On the flow, each
 * departure in the line (a return, a send-back, a deviation, a spent budget) lights its steps on
 * the canvas while hovered or focused, and holds them lit once pressed.
 */
const props = defineProps<
  PlanSummaryCounts & {
    taskId: TaskId
    steps: readonly TaskStep[]
    draftCount: number
    canShowFlow: boolean
    listKeys: boolean
    /** How many times the flow went back to a step it had entered. */
    returned?: number
  }
>()

const hideDone = defineModel<boolean>('hideDone', { required: true })
const view = defineModel<'list' | 'flow'>('view', { required: true })
const emphasis = defineModel<LoopEmphasis | null>('emphasis', { default: null })

defineEmits<{ 'show-drafts': []; 'review-next': [] }>()

const VIEWS: readonly SegmentOption<'list' | 'flow'>[] = [
  { value: 'list', label: 'List' },
  { value: 'flow', label: 'Flow' }
]

const summary = computed(() => planSummary(props))
const running = computed(() => props.runningNumber !== null)
const adherence = useTaskAdherence(toRef(props, 'taskId'), toRef(props, 'steps'))
const spent = computed(() => (adherence.value ? spentBudgets(adherence.value.visits) : 0))
const measured = computed(() => adherence.value !== null && adherence.value.stepsTotal > 0)

interface Departure {
  readonly kind: LoopEmphasis
  readonly count: number
  readonly words: string
}

const ALWAYS_SHOWN: readonly LoopEmphasis[] = ['sent-back', 'deviation']

const departures = computed((): readonly Departure[] => {
  const figures = adherence.value
  if (!figures) return []
  const all: Departure[] = [
    { kind: 'sent-back', count: figures.sentBack, words: 'sent back' },
    { kind: 'returned', count: props.returned ?? 0, words: 'returned' },
    { kind: 'deviation', count: figures.deviations, words: figures.deviations === 1 ? 'deviation' : 'deviations' },
    { kind: 'budget', count: spent.value, words: spent.value === 1 ? 'budget spent' : 'budgets spent' }
  ]
  return all.filter((departure) => departure.count > 0 || ALWAYS_SHOWN.includes(departure.kind))
})
const lights = computed(() => view.value === 'flow')

const hovered = ref<LoopEmphasis | null>(null)
const pinned = ref<LoopEmphasis | null>(null)
watch([hovered, pinned, lights], () => {
  emphasis.value = lights.value ? (hovered.value ?? pinned.value) : null
})

function togglePinned(kind: LoopEmphasis): void {
  pinned.value = pinned.value === kind ? null : kind
}

const open = ref(false)
const host = ref<HTMLElement | null>(null)
useDismissable(host, open)
</script>

<template>
  <div class="relative z-10 flex min-h-11 shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-b border-border px-6 py-1.5" data-testid="plan-bar">
    <PlanTube class="w-40 shrink-0 @max-[68rem]/task:w-28" :done="done" :claimed="claimed" :total="total" :live="running" size="md" />
    <p class="text-small text-text-muted" data-testid="plan-summary-line">
      <b v-if="summary.lead" class="font-semibold" :class="summary.waitsForReader ? 'text-text' : 'text-session-strong'">
        {{ summary.lead }}
      </b>
      {{ ' ' }}<span class="@max-[68rem]/task:hidden">{{ summary.tally }}</span>
      <button
        v-if="draftCount > 0"
        type="button"
        class="focus-ring ml-2 rounded-key text-text-subtle transition-colors hover:text-text"
        data-testid="steps-draft-count"
        @click="$emit('show-drafts')"
      >
        {{ draftCount }} in draft
      </button>
    </p>

    <div v-if="measured && adherence" ref="host" class="relative flex items-center">
      <div class="flex items-center text-small text-text-muted" role="group" aria-label="Plan adherence" data-testid="adherence-figures">
        <span class="px-2.5"><b class="font-mono font-medium text-text">{{ adherence.acceptedFirstTime }}/{{ adherence.stepsDone }}</b> first time</span>
        <template v-for="departure in departures" :key="departure.kind">
          <button
            v-if="lights && departure.count > 0"
            type="button"
            class="focus-ring flex h-7 cursor-pointer items-center gap-1.5 rounded-control px-2.5 transition-colors hover:bg-surface-raised hover:text-text"
            :class="[pinned === departure.kind && 'bg-surface-raised text-text', departure.kind === 'budget' && 'text-warn']"
            :aria-pressed="pinned === departure.kind"
            :aria-label="`${departure.count} ${departure.words}: light the steps on the flow`"
            :data-testid="`adherence-light-${departure.kind}`"
            @pointerenter="hovered = departure.kind"
            @pointerleave="hovered = null"
            @focus="hovered = departure.kind"
            @blur="hovered = null"
            @click="togglePinned(departure.kind)"
          >
            <b class="font-mono font-medium" :class="departure.kind === 'budget' ? '' : 'text-text'">{{ departure.count }}</b>
            {{ departure.words }}
          </button>
          <span v-else class="px-2.5" :class="departure.kind === 'budget' && 'text-warn'" :data-testid="departure.kind === 'budget' ? 'adherence-budgets-spent-chip' : undefined">
            <b class="font-mono font-medium" :class="departure.kind === 'budget' ? '' : 'text-text'">{{ departure.count }}</b> {{ departure.words }}
          </span>
        </template>
      </div>
      <button
        type="button"
        class="focus-ring grid size-7 cursor-pointer place-items-center rounded-control text-text-subtle transition-colors hover:bg-surface-raised hover:text-text"
        :class="open && 'bg-surface-raised text-text'"
        :aria-expanded="open"
        aria-controls="plan-adherence-panel"
        aria-label="Plan adherence in full"
        data-testid="adherence-open"
        @click="open = !open"
      >
        <svg class="size-2.5 transition-transform" :class="open && 'rotate-90'" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M9 6l6 6-6 6" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </button>
      <div
        v-if="open"
        id="plan-adherence-panel"
        class="absolute left-0 top-full z-(--z-overlay) mt-1.5 w-[640px] max-w-[calc(100vw-3rem)] rounded-card border border-border-strong bg-surface px-5 py-4 shadow-(--shadow-lift)"
      >
        <PlanAdherenceFigures :adherence="adherence" />
      </div>
    </div>

    <span class="flex-1" />
    <AppButton
      v-if="listKeys && (done > 0 || claimed > 0)"
      variant="quiet"
      size="sm"
      :aria-pressed="hideDone"
      data-testid="toggle-hide-done"
      @click="hideDone = !hideDone"
    >
      {{ hideDone ? 'Show done' : 'Hide done' }}
    </AppButton>
    <AppButton v-if="claimed > 0" variant="primary" size="sm" data-testid="plan-review-next" @click="$emit('review-next')">Review next</AppButton>
    <SegmentedControl v-if="canShowFlow" v-model="view" :options="VIEWS" label="Show the steps as" size="sm" />
  </div>
</template>
