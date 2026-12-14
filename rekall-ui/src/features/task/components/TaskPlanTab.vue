<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { revealScrollBehavior } from '@/common/config/motion'
import { useNarrowerThan } from '@/composables/useNarrowerThan'
import AppConfirm from '@/components/ui/AppConfirm.vue'
import StepFlowView from '@/features/flow/components/StepFlowView.vue'
import GraphAttachPanel from '@/features/graph/components/GraphAttachPanel.vue'
import PlanBar from '@/features/steps/components/PlanBar.vue'
import PlanOverview from '@/features/steps/components/PlanOverview.vue'
import PlanSessionList from '@/features/steps/components/PlanSessionList.vue'
import StepAddForm from '@/features/steps/components/StepAddForm.vue'
import StepDecisionKeys from '@/features/steps/components/StepDecisionKeys.vue'
import StepDecisionPanel from '@/features/steps/components/StepDecisionPanel.vue'
import StepDraftPanel from '@/features/steps/components/StepDraftPanel.vue'
import StepDraftShelf from '@/features/steps/components/StepDraftShelf.vue'
import StepsEmptyState from '@/features/steps/components/StepsEmptyState.vue'
import TaskHandedInPanel from '@/features/task/components/TaskHandedInPanel.vue'
import TaskWidthMenu from '@/features/task/components/TaskWidthMenu.vue'
import { columnMaxWidth } from '@/features/task/model/task-width'
import { usePreferencesStore } from '@/features/settings/store/preferences.store'
import type { LoopEmphasis } from '@/features/flow/lib/loop-emphasis'
import { readFlow } from '@/features/flow/lib/step-flow'
import { useTaskPlan } from '@/features/steps/composables/useTaskPlan'
import { isTypingTarget, neighboursOf } from '@/features/steps/lib/step-navigation'
import { sessionPlaces } from '@/features/steps/lib/step-places'
import type { StepSession } from '@/features/steps/lib/step-sessions'
import { stepNumberOf } from '@/features/deviations/model/deviation'
import { handedInWhole } from '@/features/task/lib/task-rows'
import { useConsoleStore } from '@/stores/console.store'
import type { Task } from '@/features/catalog/model/catalog'
import type { TaskStep } from '@/features/steps/model/task-step'
import type { TaskStepId } from '@/model/branded'

/**
 * The Plan tab: one row over the plan, then the task's steps as a list of fixed width with, beside
 * it, the decision panel of the selected step, which takes the rest and can take all of it. J and K step
 * through the list. Drafts sit under their own heading until they are promoted.
 */
/** Below this width the steps and the open step cannot sit side by side and take the tab in turn. */
const SPLIT_MIN_REM = 52

const props = defineProps<{ task: Task }>()

const plan = useTaskPlan()
const store = useConsoleStore()
const preferences = usePreferencesStore()
const router = useRouter()
const {
  editor,
  allSteps,
  checklistSteps,
  draftSteps,
  visibleSteps,
  visibleSessions,
  sessions,
  allDone,
  currentId,
  firstClaimed,
  canLayGraph,
  hideDone,
  view,
  reopenArmed,
  recentlyAccepted,
  reopeningAccepted,
  justAddedId,
  promoting,
  deleting,
  deletingBlast,
  newTitle,
  newSkills,
  newSession
} = plan

const focused = ref(false)
const reading = ref(false)
const canvasSelection = ref<TaskStepId | null>(null)
const emphasis = ref<LoopEmphasis | null>(null)
const returned = computed(() => readFlow(checklistSteps.value).returns)
const tabEl = ref<HTMLElement | null>(null)
const narrow = useNarrowerThan(tabEl, SPLIT_MIN_REM)
const draftsEl = ref<InstanceType<typeof StepDraftShelf> | null>(null)
const listEl = ref<HTMLElement | null>(null)

const counts = computed(() => ({
  done: checklistSteps.value.filter((step) => step.done).length,
  claimed: checklistSteps.value.filter((step) => step.state === 'CLAIMED').length,
  total: checklistSteps.value.length
}))
const runningNumber = computed(() => {
  const step = checklistSteps.value.find((candidate) => candidate.state === 'RUNNING')
  return step ? numberOf(step) : null
})
const selectedStep = computed(
  () => checklistSteps.value.find((step) => step.id === editor.expandedId.value) ?? null
)
const selectedDraft = computed(
  () => draftSteps.value.find((step) => step.id === editor.expandedId.value) ?? null
)
const handedIn = computed(() => handedInWhole(props.task))
const hasChecklist = computed(() => checklistSteps.value.length > 0)
const readingFromCanvas = computed(
  () => view.value === 'flow' && hasChecklist.value && reading.value && selectedStep.value !== null
)
const showsPanel = computed(
  () =>
    (view.value === 'list' || readingFromCanvas.value) &&
    (hasChecklist.value || handedIn.value || draftSteps.value.length > 0)
)
const hasOpenStep = computed(() => selectedStep.value !== null || selectedDraft.value !== null)
const listHidden = computed(() => {
  if (readingFromCanvas.value) return true
  if (view.value !== 'list') return false
  return narrow.value ? hasOpenStep.value : focused.value && selectedStep.value !== null
})
const showsAside = computed(() => showsPanel.value && !(narrow.value && hasChecklist.value && !hasOpenStep.value))
const splitsTab = computed(() => showsAside.value && !listHidden.value)
const decisionStep = computed(() => (showsAside.value ? selectedStep.value : null))
const acceptance = computed(() => {
  const step = recentlyAccepted.value
  return step ? { number: numberOf(step), title: step.title } : null
})
const neighbours = computed(() =>
  selectedDraft.value
    ? neighboursOf(draftSteps.value, selectedDraft.value.id)
    : neighboursOf(visibleSteps.value, selectedStep.value?.id ?? null)
)
const draftNumber = computed(() => draftSteps.value.findIndex((step) => step.id === selectedDraft.value?.id) + 1)
const hasNoSteps = computed(() => checklistSteps.value.length === 0 && draftSteps.value.length === 0)

function numberOf(step: TaskStep): number {
  return stepNumberOf(step, allSteps.value) ?? 0
}

function select(step: TaskStep): void {
  editor.flush()
  editor.open(step)
}

function markDecisionStep(): void {
  if (decisionStep.value) void plan.markForward(decisionStep.value)
}

function sendDecisionStepBack(): void {
  if (decisionStep.value) void plan.sendBack(decisionStep.value)
}

function revealRow(id: TaskStepId, behavior: ScrollBehavior, block: ScrollLogicalPosition = 'center'): void {
  listEl.value
    ?.querySelector<HTMLElement>(`[data-step-id="${id}"]`)
    ?.scrollIntoView({ block, behavior })
}

async function stepTo(step: TaskStep): Promise<void> {
  select(step)
  await nextTick()
  revealRow(step.id, 'auto', 'nearest')
}

function toggleFocus(): void {
  if (narrow.value || readingFromCanvas.value) showOverview()
  else focused.value = !focused.value
}

function showOverview(): void {
  editor.flush()
  reading.value = false
  editor.close()
}

function stepThroughWithKeys(event: KeyboardEvent): void {
  if (event.metaKey || event.ctrlKey || event.altKey || isTypingTarget(event.target)) return
  if (!showsPanel.value || deleting.value) return
  if (event.key === 'Escape' && hasChecklist.value && (selectedStep.value || selectedDraft.value)) {
    showOverview()
    return
  }
  const target = event.key === 'j' ? neighbours.value.next : event.key === 'k' ? neighbours.value.previous : null
  if (!target) return
  event.preventDefault()
  void stepTo(target)
}

watch(selectedStep, (step) => {
  if (!step) {
    focused.value = false
    reading.value = false
  } else if (reading.value) canvasSelection.value = step.id
})

watch(view, (shown) => {
  reading.value = false
  if (shown === 'flow' && selectedStep.value) canvasSelection.value = selectedStep.value.id
})

watch(
  () => props.task.id,
  () => {
    reading.value = false
    canvasSelection.value = null
  }
)

// A task with only drafts has no overview to rest on, so its first draft is always open.
watch(
  () => [hasChecklist.value, handedIn.value, selectedDraft.value, draftSteps.value[0]] as const,
  ([checklist, handed, open, first]) => {
    if (!checklist && !handed && !open && first) select(first)
  },
  { immediate: true }
)

onMounted(() => window.addEventListener('keydown', stepThroughWithKeys))
onBeforeUnmount(() => window.removeEventListener('keydown', stepThroughWithKeys))

async function reviewNext(): Promise<void> {
  const step = firstClaimed.value
  if (!step) return
  select(step)
  if (view.value === 'flow') {
    reading.value = true
    return
  }
  await nextTick()
  revealRow(step.id, revealScrollBehavior())
}

async function showDrafts(): Promise<void> {
  view.value = 'list'
  await nextTick()
  ;(draftsEl.value?.$el as HTMLElement | undefined)?.scrollIntoView({ block: 'nearest', behavior: revealScrollBehavior() })
}

async function add(): Promise<void> {
  const created = await plan.add()
  if (created) await showDrafts()
}

async function focusAdd(): Promise<void> {
  await nextTick()
  document.getElementById('new-step')?.focus()
}

function showAttachedGraph(): void {
  view.value = 'flow'
}

function openFromFlow(id: TaskStepId): void {
  const step = checklistSteps.value.find((candidate) => candidate.id === id)
  if (!step) return
  if (step.done) hideDone.value = false
  select(step)
  canvasSelection.value = id
  reading.value = true
}

function openDeviation(stepNumber: number): void {
  store.openDeviation(stepNumber)
  void router.push({ name: 'task', params: { id: props.task.id, tab: 'deviations' } })
}

function sessionNumbered(number: number): StepSession | undefined {
  return sessions.value.find((session) => session.number === number)
}

async function runIn(step: TaskStep, sessionNumber: number): Promise<void> {
  const session = sessionNumbered(sessionNumber)
  if (session) await plan.moves.runIn(step, session)
}

async function promoteInto(draft: TaskStep, sessionNumber: number): Promise<void> {
  const session = sessionNumbered(sessionNumber)
  if (session) await plan.moves.promoteInto(draft, session)
}

async function nudge(step: TaskStep, by: number): Promise<void> {
  await plan.moves.nudge(step, by)
  await nextTick()
  listEl.value?.querySelector<HTMLElement>(`[data-step-id="${step.id}"] [data-testid="plan-step-title"]`)?.focus()
}
</script>

<template>
  <div ref="tabEl" class="@container flex min-h-0 flex-1 flex-col" data-testid="plan-tab">
    <PlanBar
      v-if="hasChecklist"
      v-model:hide-done="hideDone"
      v-model:view="view"
      v-model:emphasis="emphasis"
      v-bind="counts"
      :task-id="task.id"
      :steps="allSteps"
      :running-number="runningNumber"
      :draft-count="draftSteps.length"
      :returned="returned"
      :list-keys="view === 'list'"
      @show-drafts="showDrafts"
      @review-next="reviewNext"
    />

    <div
      class="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)_auto]"
      :class="splitsTab ? 'grid-cols-[calc(var(--spacing)*105)_minmax(0,1fr)]' : 'grid-cols-1'"
    >
      <section
        class="col-start-1 row-start-1 flex min-h-0 min-w-0 flex-col"
        :class="[splitsTab && 'row-span-2 border-r border-border', listHidden && 'hidden']"
        aria-label="Steps"
      >
        <Transition name="route-pane" @leave="(_element, done) => done()">
          <StepFlowView
            v-if="view === 'flow' && hasChecklist && !readingFromCanvas"
            v-model:selected-id="canvasSelection"
            :task="task"
            :steps="checklistSteps"
            :emphasis="emphasis"
            @open-detail="openFromFlow"
          />

          <div v-else-if="!readingFromCanvas" ref="listEl" class="min-h-0 min-w-0 flex-1 overflow-y-auto pb-6 pt-1" :class="splitsTab ? 'px-3' : 'px-6 pt-4'">
            <template v-if="hasNoSteps">
              <GraphAttachPanel :task="task" :has-steps="false" @attached="showAttachedGraph" />
              <p v-if="handedIn" class="py-6 text-small text-text-muted" data-testid="plan-handed-in">
                This task was handed in whole. Review it on the right.
              </p>
              <StepsEmptyState v-else :anchor="task.anchor" @draft-first="focusAdd" />
            </template>

            <template v-else>
              <template v-if="hasChecklist">
                <p v-if="!visibleSteps.length" class="px-2 py-6 text-small text-text-subtle">
                  Every step is done. Show them again to correct one.
                </p>
                <template v-else>
                  <PlanSessionList
                    :sessions="visibleSessions"
                    :steps="checklistSteps"
                    :drag="plan.drag"
                    :selected-id="selectedStep?.id ?? null"
                    :current-id="currentId"
                    :all-done="allDone"
                    :number-of="numberOf"
                    @select="select"
                    @mark-forward="plan.markForward"
                    @to-draft="plan.returnToDraft"
                    @remove="(step) => (deleting = step)"
                    @nudge="nudge"
                    @run-in="runIn"
                    @alone="plan.moves.placeAlone"
                    @nudge-session="plan.moves.nudgeSession"
                    @session="(step, startsSession) => plan.chooseSession(step, startsSession)"
                    @choose-provider="(session, provider) => plan.chooseSessionProvider(session, provider)"
                  />
                  <p class="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 px-2 text-caption text-text-subtle" data-testid="plan-pass-legend">
                    <span class="flex gap-0.5" aria-hidden="true">
                      <span class="h-1.5 w-3 rounded-key bg-warn" />
                      <span class="h-1.5 w-3 rounded-key bg-safe" />
                      <span class="h-1.5 w-3 rounded-key bg-session" />
                    </span>
                    One bar per pass: yellow sent back, green accepted, indigo in hand.
                  </p>
                </template>
              </template>

              <StepDraftShelf
                v-if="draftSteps.length"
                ref="draftsEl"
                :steps="draftSteps"
                :task="task"
                :selected-id="selectedDraft?.id ?? null"
                :promoting="promoting"
                :sessions="sessionPlaces(sessions, null)"
                :dragging-id="plan.drag.dragged.value?.id ?? null"
                @select="stepTo"
                @promote="plan.promote"
                @promote-into="promoteInto"
                @promote-alone="(step) => plan.moves.promoteAlone(step, null)"
                @drag-start="plan.drag.start"
                @drag-end="plan.drag.end"
                @move="plan.move"
                @remove="(step) => (deleting = step)"
              />
            </template>
          </div>
        </Transition>

        <StepAddForm
          v-if="view === 'list' || !hasChecklist"
          v-model="newTitle"
          v-model:skills="newSkills"
          v-model:new-session="newSession"
          @submit="add"
        />
      </section>

      <aside
        v-if="showsAside"
        class="row-start-1 flex min-h-0 min-w-0 flex-col bg-surface"
        :class="splitsTab ? 'col-start-2' : 'col-start-1'"
        data-testid="plan-decision"
      >
        <StepDecisionPanel
          v-if="selectedStep"
          class="route-pane-in"
          :step="selectedStep"
          :task="task"
          :number="numberOf(selectedStep)"
          :total="checklistSteps.length"
          :reopen-armed="reopenArmed === selectedStep.id"
          pinned
          :focused="listHidden"
          :return-to="readingFromCanvas ? 'canvas' : 'overview'"
          :neighbours="neighbours"
          :max-width="columnMaxWidth(preferences.taskWidth)"
          @reopen="plan.reopen(selectedStep)"
          @select="stepTo"
          @overview="showOverview"
          @toggle-focus="toggleFocus"
          @open-deviation="openDeviation"
        >
          <template #controls><TaskWidthMenu v-model="preferences.taskWidth" /></template>
        </StepDecisionPanel>
        <StepDraftPanel
          v-else-if="selectedDraft"
          :key="selectedDraft.id"
          class="route-pane-in"
          :step="selectedDraft"
          :task="task"
          :task-steps="allSteps"
          :number="draftNumber"
          :total="draftSteps.length"
          :neighbours="neighbours"
          :promoting="promoting === selectedDraft.id"
          :autofocus="justAddedId === selectedDraft.id"
          :has-overview="hasChecklist"
          :max-width="columnMaxWidth(preferences.taskWidth)"
          @promote="plan.promote(selectedDraft)"
          @remove="deleting = selectedDraft"
          @session="(startsSession) => plan.chooseSession(selectedDraft!, startsSession)"
          @select="stepTo"
          @overview="showOverview"
        >
          <template #controls><TaskWidthMenu v-model="preferences.taskWidth" /></template>
        </StepDraftPanel>
        <PlanOverview
          v-else-if="hasChecklist"
          class="route-pane-in"
          :task="task"
          :steps="checklistSteps"
          :draft-count="draftSteps.length"
          :can-lay-graph="canLayGraph"
          :number-of="numberOf"
          @select="stepTo"
          @accept-all="plan.acceptAll"
          @show-drafts="showDrafts"
          @open-deviation="openDeviation"
          @attached="showAttachedGraph"
        />
        <div v-else-if="handedIn" class="route-pane-in min-h-0 flex-1 page-scroll px-8 py-6">
          <TaskHandedInPanel :task="task" />
        </div>
      </aside>

      <StepDecisionKeys
        class="row-start-2 min-w-0"
        :class="splitsTab ? 'col-start-2' : 'col-start-1'"
        :step="decisionStep"
        :acceptance="acceptance"
        :reopening="reopeningAccepted"
        :max-width="columnMaxWidth(preferences.taskWidth)"
        @accept="markDecisionStep"
        @mark-done="markDecisionStep"
        @send-back="sendDecisionStepBack"
        @reopen="plan.reopenAccepted"
        @dismiss="plan.dismissAcceptance"
      />
    </div>

    <Transition name="dialog">
      <AppConfirm
        v-if="deleting"
        title="Delete this step?"
        :body="`Removes &quot;${deleting.title}&quot; from this task's checklist.`"
        :blast="deletingBlast"
        confirm-label="Delete step"
        @cancel="deleting = null"
        @confirm="plan.removeDeleting"
      />
    </Transition>
  </div>
</template>
