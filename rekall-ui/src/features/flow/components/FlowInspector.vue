<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import CloseGlyph from '@/components/ui/CloseGlyph.vue'
import { preferredProvider } from '@/common/config/session-launch'
import SessionProviderMark from '@/features/claude/components/SessionProviderMark.vue'
import { SESSION_PROVIDER_LABEL, type SessionProvider } from '@/features/claude/model/session-provider'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import StepSeal from '@/features/steps/components/StepSeal.vue'
import { summaryOf } from '@/features/project/lib/task-step-line'
import { sessionAccent, sessionProviderOf } from '@/features/flow/lib/session-marks'
import { standingWords } from '@/features/flow/lib/step-standing'
import type { StepFlow } from '@/features/flow/lib/step-flow'
import type { TaskStep } from '@/features/steps/model/task-step'
import type { RouteTarget } from '@/features/flow/lib/route-target'
import type { StepLinkId, TaskStepId } from '@/model/branded'
import FlowDestinations from './FlowDestinations.vue'
import FlowRouteEditor from './FlowRouteEditor.vue'
import FlowVisitBudget from './FlowVisitBudget.vue'
import FlowVisitHistory from './FlowVisitHistory.vue'

/**
 * The step picked on the canvas, read before it is edited: what it is for, where it leads and what
 * the work has done there. Editing the routes and the visit limit is an explicit second state,
 * which a route drawn on the canvas also opens.
 */
const props = defineProps<{
  step: TaskStep
  flow: StepFlow
  busy: boolean
  drawn?: { from: TaskStepId; to: RouteTarget; nonce: number } | null
  /** False while selection moves by keyboard: the change lands without motion. */
  animated: boolean
}>()

const emit = defineEmits<{
  select: [id: TaskStepId]
  close: []
  'open-detail': [id: TaskStepId]
  'add-route': [to: RouteTarget, outcome: string]
  'edit-route': [id: StepLinkId, patch: { toStepId?: TaskStepId; endsFlow?: boolean; outcome?: string }]
  'remove-route': [id: StepLinkId]
  'limit-visits': [maxVisits: number | null]
}>()

const editing = ref(false)
const showsEditor = computed(() => editing.value && props.flow.isFlow)
const drawnHere = ref<{ to: RouteTarget; nonce: number } | null>(null)
const destinations = ref<InstanceType<typeof FlowDestinations> | null>(null)
const editor = ref<InstanceType<typeof FlowRouteEditor> | null>(null)

const terminals = useTerminalStore()
const fallbackProvider = computed<SessionProvider>(
  () => terminals.terminalForTask(props.step.taskId)?.provider ?? preferredProvider()
)
const stepSession = computed(() => {
  const number = props.flow.sessionOf.get(props.step.id)
  if (number === undefined) return null
  const provider = sessionProviderOf(props.flow, number, fallbackProvider.value)
  return {
    number,
    opens: props.flow.sessionOpeners.has(props.step.id),
    provider,
    providerLabel: provider ? SESSION_PROVIDER_LABEL[provider] : null,
    accent: sessionAccent(number)
  }
})

const current = computed(() => props.step.id === props.flow.activeId)
const standing = computed(() => standingWords(props.step, current.value, props.flow.isFlow))
const summary = computed(() => summaryOf(props.step.guideMarkdown) || summaryOf(props.step.bodyMarkdown))

watch(
  () => props.step.id,
  () => {
    editing.value = false
    drawnHere.value = null
  }
)

watch(
  () => props.drawn?.nonce,
  () => {
    if (!props.drawn || props.drawn.from !== props.step.id || !props.flow.isFlow) return
    drawnHere.value = props.drawn
    editing.value = true
  },
  { immediate: true }
)

async function openEditor(): Promise<void> {
  editing.value = true
  await nextTick()
  editor.value?.focus()
}

async function closeEditor(): Promise<void> {
  editing.value = false
  await nextTick()
  destinations.value?.focusEdit()
}
</script>

<template>
  <aside
    class="flex min-h-0 flex-col overflow-y-auto"
    aria-label="Selected step"
    data-testid="flow-inspector"
    :data-editing="showsEditor ? 'true' : undefined"
  >
    <Transition :name="animated ? 'disclosure' : ''" @leave="(_element, done) => done()">
      <div
        :key="`${step.id}:${showsEditor}`"
        class="grid grid-cols-1 content-start"
        :class="!showsEditor && '@min-[36rem]:grid-cols-2 @min-[52rem]:grid-cols-1'"
      >
        <section class="grid content-start gap-2 p-4" aria-labelledby="flow-step-title">
          <div class="flex items-center gap-2 text-caption">
            <span class="relative block size-[18px] shrink-0" aria-hidden="true">
              <StepSeal :state="step.state" :next="current && step.state === 'OPEN'" />
            </span>
            <strong class="font-semibold text-text">Step {{ step.position + 1 }}</strong>
            <span class="text-text-subtle" aria-hidden="true">·</span>
            <span :class="current ? 'text-accent' : 'text-text-muted'" data-testid="flow-step-standing">{{ standing }}</span>
            <button
              type="button"
              class="focus-ring ml-auto grid size-7 cursor-pointer place-items-center rounded-control text-text-subtle transition-colors hover:text-text"
              aria-label="Close the step panel"
              data-testid="flow-inspector-close"
              @click="emit('close')"
            >
              <CloseGlyph />
            </button>
          </div>
          <h3 id="flow-step-title" class="text-title font-semibold leading-snug text-text">{{ step.title }}</h3>
          <div
            v-if="stepSession"
            class="flex flex-wrap items-center gap-1.5 text-caption text-text-muted"
            :style="{ '--session-accent': stepSession.accent }"
            data-testid="flow-inspector-session"
          >
            <span class="size-2 shrink-0 rounded-full" :style="{ background: stepSession.accent }" aria-hidden="true" />
            <span class="font-medium text-text">Session {{ stepSession.number }}</span>
            <span v-if="stepSession.provider" class="inline-flex items-center gap-1">
              <span class="text-text-subtle" aria-hidden="true">·</span>
              <SessionProviderMark :provider="stepSession.provider" :size="11" />
              <span>{{ stepSession.providerLabel }}</span>
            </span>
            <span v-if="stepSession.opens" class="text-text-subtle">· opens new session</span>
          </div>
          <template v-if="!showsEditor">
            <p v-if="summary" class="line-clamp-4 text-body leading-relaxed text-text-muted" data-testid="flow-step-summary">
              {{ summary }}
            </p>
            <div>
              <AppButton size="sm" data-testid="flow-open-detail" @click="emit('open-detail', step.id)">
                Open full step
              </AppButton>
            </div>
          </template>
        </section>

        <div v-if="showsEditor" class="grid gap-5 border-t border-border p-4" data-testid="flow-editor">
          <header class="flex items-center gap-2">
            <h4 class="flex-1 text-body font-semibold text-text">Edit routes</h4>
            <AppButton size="sm" data-testid="flow-summary-back" @click="closeEditor">← Summary</AppButton>
          </header>
          <FlowRouteEditor
            ref="editor"
            :step="step"
            :steps="flow.steps"
            :busy="busy"
            :drawn="drawnHere"
            @add="(to, outcome) => emit('add-route', to, outcome)"
            @edit="(id, patch) => emit('edit-route', id, patch)"
            @remove="(id) => emit('remove-route', id)"
          />
          <FlowVisitBudget :step="step" :busy="busy" @limit="(max) => emit('limit-visits', max)" />
        </div>

        <div v-else class="border-border @min-[36rem]:border-l @min-[52rem]:border-l-0 @min-[52rem]:border-t">
          <FlowDestinations
            ref="destinations"
            :step="step"
            :flow="flow"
            @select="(id) => emit('select', id)"
            @edit="openEditor"
          />
          <FlowVisitHistory v-if="flow.isFlow" :step="step" :flow="flow" />
        </div>
      </div>
    </Transition>
  </aside>
</template>
