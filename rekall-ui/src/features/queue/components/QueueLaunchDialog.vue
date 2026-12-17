<script setup lang="ts">
import { computed, nextTick, onMounted, ref, useId, watch } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import DialogCloseKey from '@/components/ui/DialogCloseKey.vue'
import type { Task } from '@/features/catalog/model/catalog'
import SessionProviderMark from '@/features/claude/components/SessionProviderMark.vue'
import { useNextSessionProvider } from '@/features/claude/composables/useNextSessionProvider'
import { useRunProvider } from '@/features/claude/composables/useRunProvider'
import { useSessionProviderOptions } from '@/features/claude/composables/useSessionProviderOptions'
import { SESSION_PROVIDER_LABEL, type SessionProvider } from '@/features/claude/model/session-provider'
import { useClaudeModelsStore } from '@/features/claude/store/claudeModels.store'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import { useAntigravityStore } from '@/features/antigravity/store/antigravity.store'
import { useCodexStore } from '@/features/codex/store/codex.store'
import {
  queueEffortOptions,
  queueLaunchDefaults,
  queueLaunchRequest,
  queueModelEffort,
  queueModelOptions,
  queueSessionState,
  type QueueLaunchDraft
} from '@/features/queue/model/queue-launch'
import { isQueued, type QueueTaskRequest } from '@/features/queue/model/runQueue'
import { useRunQueueStore } from '@/features/queue/store/runQueue.store'

const props = defineProps<{
  task: Pick<Task, 'id' | 'anchor' | 'title'>
  mode: 'add' | 'run'
  submit: (launch: QueueTaskRequest) => Promise<void>
}>()
const emit = defineEmits<{ close: []; complete: []; setup: [] }>()

const claude = useClaudeModelsStore()
const codex = useCodexStore()
const antigravity = useAntigravityStore()
const queue = useRunQueueStore()
const terminals = useTerminalStore()
const { options, missing } = useSessionProviderOptions()
const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
const title = computed(() => props.mode === 'add' ? 'Add to run queue' : 'Run in queue')
const sessionState = computed(() => queueSessionState(terminals.terminalForTask(props.task.id)))
const planningSession = computed(() => (sessionState.value.kind === 'planning' ? sessionState.value : null))
const sessionBlocker = computed(() => (sessionState.value.kind === 'blocked' ? sessionState.value.message : null))
const confirmLabel = computed(() => {
  if (planningSession.value) {
    return props.mode === 'run' && queue.queue.state === 'IDLE'
      ? 'Close session and start queue'
      : 'Close session and add to queue'
  }
  if (props.mode === 'add') return 'Add to queue'
  if (queue.queue.state === 'IDLE') return 'Add and start queue'
  return queue.queue.state === 'RUNNING' ? 'Add to running queue' : 'Add to queue'
})

const runProvider = useRunProvider(() => props.task.id)
const plannedProvider = useNextSessionProvider(() => props.task.id)
const catalogs = computed(() => ({ CLAUDE: claude.models, CODEX: codex.models, ANTIGRAVITY: antigravity.models }))
const draft = ref(seedProvider(runProvider.value))
let edited = false
const saving = ref(false)
const error = ref<string | null>(null)
type CatalogState = 'idle' | 'loading' | 'retrying' | 'ready' | 'failed'
const catalogStates = ref<Record<SessionProvider, CatalogState>>({ CLAUDE: 'idle', CODEX: 'idle', ANTIGRAVITY: 'idle' })
const providerMissing = computed(() => missing(draft.value.provider))
const missingOptions = computed(() => options().some((option) => option.unavailable))
const alreadyQueued = computed(() => isQueued(queue.queue, props.task.id))
const blocked = computed(() => sessionBlocker.value || alreadyQueued.value || providerMissing.value)
const catalogProvider = computed(() => blocked.value ? null : draft.value.provider)
const catalog = computed(() => catalogStates.value[draft.value.provider])
const catalogLoading = computed(() => catalogProvider.value !== null && catalog.value !== 'ready' && catalog.value !== 'failed')
const fieldsDisabled = computed(() => Boolean(blocked.value) || catalogLoading.value || saving.value)
const modelOptions = computed(() => queueModelOptions(draft.value, catalogs.value))
const effortOptions = computed(() => queueEffortOptions(draft.value, catalogs.value))
const effortHint = computed(() => {
  if (draft.value.provider === 'ANTIGRAVITY') return 'Antigravity starts with the selected model. It has no effort setting.'
  if (draft.value.provider === 'CODEX' && draft.value.model === 'default') {
    return 'Choose a model to set its effort. The account default picks both.'
  }
  if (catalog.value === 'ready' && effortOptions.value.length < 2) return 'This model takes no effort level.'
  return null
})
const modelId = useId()
const effortId = useId()
const providerName = useId()
const fieldset = ref<HTMLFieldSetElement | null>(null)
const blockedMessage = ref<HTMLElement | null>(null)
const refusal = ref<HTMLElement | null>(null)

function seedProvider(provider: SessionProvider): QueueLaunchDraft {
  const seeded = queueLaunchDefaults(provider)
  return { ...seeded, effort: queueModelEffort(seeded, catalogs.value, false) }
}

function chooseModel(model: string): void {
  edited = true
  const next = { ...draft.value, model }
  draft.value = { ...next, effort: queueModelEffort(next, catalogs.value, true) }
}

function chooseEffort(effort: string): void {
  edited = true
  draft.value = { ...draft.value, effort }
}

function chooseProvider(provider: SessionProvider): void {
  edited = true
  draft.value = seedProvider(provider)
  error.value = null
}

async function readModels(provider: SessionProvider): Promise<boolean> {
  if (provider === 'CLAUDE') {
    await claude.load()
    return !claude.failed
  }
  const store = provider === 'CODEX' ? codex : antigravity
  await store.loadModels()
  return true
}

async function loadCatalog(retry = false): Promise<void> {
  const target = catalogProvider.value
  if (!target || catalogStates.value[target] === 'loading' || catalogStates.value[target] === 'retrying') return
  const invoker = document.activeElement
  catalogStates.value[target] = retry ? 'retrying' : 'loading'
  try {
    catalogStates.value[target] = await readModels(target) ? 'ready' : 'failed'
  } catch {
    catalogStates.value[target] = 'failed'
  }
  if (draft.value.provider !== target) return
  if (catalogStates.value[target] === 'ready') {
    draft.value = { ...draft.value, effort: queueModelEffort(draft.value, catalogs.value, false) }
  }
  if (retry && catalogStates.value[target] === 'ready') {
    await nextTick()
    if ((document.activeElement === document.body || document.activeElement === invoker) && draft.value.provider === target) {
      document.getElementById(modelId)?.focus()
    }
  }
}

watch(catalogProvider, (target) => {
  if (target && catalogStates.value[target] === 'idle') void loadCatalog()
}, { immediate: true })
watch(runProvider, (provider) => {
  if (!edited && !saving.value) draft.value = seedProvider(provider)
})

function dismiss(): void {
  if (saving.value) return
  emit('close')
  void nextTick(() => opener?.focus({ preventScroll: true }))
}

async function confirm(): Promise<void> {
  if (fieldsDisabled.value) return
  saving.value = true
  error.value = null
  try {
    const request = queueLaunchRequest(props.task.id, draft.value, planningSession.value?.sessionId)
    await props.submit(request)
    if (request.planningSessionId) {
      void terminals.load().catch(() => undefined)
    }
    emit('complete')
    if (props.mode === 'add') await nextTick(() => opener?.focus({ preventScroll: true }))
  } catch (failure: unknown) {
    error.value = failure instanceof Error ? failure.message : 'Could not add the task to the queue.'
    await nextTick()
    refusal.value?.focus()
  } finally {
    saving.value = false
  }
}

onMounted(() => {
  if (sessionBlocker.value || alreadyQueued.value) {
    blockedMessage.value?.focus()
    return
  }
  const radio = fieldset.value?.querySelector<HTMLInputElement>('input:checked:not(:disabled)')
    ?? fieldset.value?.querySelector<HTMLInputElement>('input:not(:disabled)')
  const target = radio ?? blockedMessage.value
  target?.focus()
})
</script>

<template>
  <AppDialog
    :label="title"
    :dismissible="!saving"
    :scrim="mode === 'add' ? 'light' : 'heavy'"
    panel-class="max-w-lg max-h-[calc(100dvh-2.5rem)] overflow-y-auto"
    panel-testid="queue-launch-dialog"
    @dismiss="dismiss"
  >
    <form :aria-busy="saving" @submit.prevent="confirm">
      <header class="flex items-start justify-between gap-3 border-b border-border px-4 py-3">
        <div class="min-w-0">
          <h2 class="text-title font-semibold text-text">{{ title }}</h2>
          <p class="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-small text-text-muted">
            <code class="anchor-chip px-1.5 py-0.5">{{ task.anchor }}</code>
            <span class="min-w-0 [overflow-wrap:anywhere]">{{ task.title }}</span>
          </p>
        </div>
        <DialogCloseKey label="Close queue configuration" :disabled="saving" @click="dismiss" />
      </header>

      <div class="@container grid gap-3.5 p-4">
        <fieldset ref="fieldset" :disabled="saving" class="min-w-0">
          <legend class="mb-1 text-small font-medium text-text">Provider</legend>
          <div class="grid grid-cols-1 gap-2 @min-[26rem]:grid-cols-3">
            <label
              v-for="option in options()"
              :key="option.provider"
              class="grid min-h-9 cursor-pointer grid-cols-[1rem_minmax(0,1fr)] items-center gap-x-2 rounded-control border border-border-strong bg-surface-raised px-2 py-1.5 text-small text-text has-checked:border-border-field has-checked:bg-surface-hover has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent has-disabled:cursor-default has-disabled:text-text-muted"
            >
              <input
                type="radio"
                :name="providerName"
                :value="option.provider"
                :checked="draft.provider === option.provider"
                :disabled="Boolean(option.unavailable)"
                class="size-3.5 accent-(--color-accent) focus-visible:outline-none"
                @change="chooseProvider(option.provider)"
              />
              <span class="flex min-w-0 items-center gap-1.5 [overflow-wrap:anywhere]">
                <SessionProviderMark :provider="option.provider" />
                {{ SESSION_PROVIDER_LABEL[option.provider] }}
              </span>
              <span v-if="option.unavailable" class="col-start-2 text-caption">CLI is not installed</span>
            </label>
          </div>
          <p v-if="plannedProvider" class="mt-2 text-small leading-snug text-text-muted" data-testid="queue-launch-planned">
            <b class="font-medium text-text">The plan sets the next session to {{ SESSION_PROVIDER_LABEL[plannedProvider] }}.</b>
            Your choice here applies to the first queue session.
          </p>
          <RouterLink
            v-if="missingOptions"
            to="/settings/sessions"
            class="focus-ring mt-2 inline-block rounded-key text-small text-text underline underline-offset-2"
            @click="emit('setup')"
          >
            Agent setup in Settings
          </RouterLink>
        </fieldset>

        <div class="grid grid-cols-1 gap-2.5 border-t border-border pt-3 @min-[26rem]:grid-cols-2">
          <div class="min-w-0">
            <label :for="modelId" class="mb-1 block text-small font-medium text-text">Model</label>
            <AppSelect
              :id="modelId"
              :model-value="draft.model"
              :options="modelOptions"
              :disabled="fieldsDisabled"
              data-testid="queue-launch-model"
              @update:model-value="chooseModel"
            />
          </div>
          <div class="min-w-0">
            <label :for="effortId" class="mb-1 block text-small font-medium text-text">Effort</label>
            <AppSelect
              :id="effortId"
              :model-value="draft.effort"
              :options="effortOptions"
              :disabled="fieldsDisabled || effortOptions.length < 2"
              data-testid="queue-launch-effort"
              @update:model-value="chooseEffort"
            />
            <p v-if="effortHint && !blocked" class="mt-1.5 text-caption text-text-muted" data-testid="queue-launch-effort-hint">{{ effortHint }}</p>
          </div>
        </div>

        <div
          v-if="blocked || catalogLoading || catalog === 'failed'"
          ref="blockedMessage"
          role="status"
          tabindex="-1"
          class="flex min-h-9 flex-wrap items-center justify-between gap-2 rounded-control border border-border bg-canvas px-2.5 py-1.5 text-small text-text-muted"
        >
          <template v-if="sessionBlocker">{{ sessionBlocker }}</template>
          <template v-else-if="alreadyQueued">This task is already in the run queue.</template>
          <template v-else-if="providerMissing">{{ providerMissing }}</template>
          <template v-else-if="catalog === 'failed' || catalog === 'retrying'">
            <span v-if="catalog === 'retrying'">Loading {{ SESSION_PROVIDER_LABEL[draft.provider] }} models…</span>
            <span v-else>Could not load {{ SESSION_PROVIDER_LABEL[draft.provider] }} models.</span>
            <AppButton size="sm" :aria-disabled="catalog === 'retrying'" @click="loadCatalog(true)">Retry</AppButton>
          </template>
          <template v-else>
            <span class="h-1 w-12 rounded-full bg-border-strong" aria-hidden="true" />
            Loading {{ SESSION_PROVIDER_LABEL[draft.provider] }} models…
          </template>
        </div>

        <div
          v-if="planningSession && !alreadyQueued"
          role="status"
          class="flex min-h-9 items-start gap-2.5 rounded-control border border-session-line bg-session-soft px-2.5 py-2 text-small text-text-muted"
          data-testid="queue-launch-handoff"
        >
          <span class="mt-[5px] size-[7px] shrink-0 rounded-full bg-session" aria-hidden="true" />
          <span>
            <span class="font-medium text-text">{{ planningSession.label }} planning session is open.</span>
            Confirming closes it before adding this task to the queue.
          </span>
        </div>

        <p v-if="error" ref="refusal" class="text-small text-danger" role="alert" tabindex="-1">{{ error }}</p>
      </div>

      <footer class="flex flex-wrap justify-end gap-2 border-t border-border px-4 py-3">
        <AppButton :disabled="saving" @click="dismiss">Cancel</AppButton>
        <AppButton
          type="submit"
          variant="primary"
          :disabled="fieldsDisabled"
          :loading="saving"
          data-testid="queue-launch-confirm"
        >
          {{ confirmLabel }}
        </AppButton>
      </footer>
    </form>
  </AppDialog>
</template>
