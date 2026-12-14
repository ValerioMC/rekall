<script setup lang="ts">
/**
 * How and when the run queue runs: the start, the usage ceiling and what each session is opened
 * with. It edits the panel's draft through its models; saving and starting stay with the panel.
 */
import { computed, onMounted, ref } from 'vue'
import AppCheckbox from '@/components/ui/AppCheckbox.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import CeilingGauge from '@/features/queue/components/CeilingGauge.vue'
import { PARALLEL_SESSIONS_CHOICES } from '@/features/queue/model/runQueue'
import { formatResetIn } from '@/common/format/countdown'
import { fetchClaudeUsage } from '@/features/claude/api/claude.api'
import {
  CLAUDE_EFFORT_CHOICES,
  CLAUDE_MODEL_CHOICES,
  claudeEffortChoiceLabel,
  claudeModelChoiceLabel,
  type ClaudeUsageLimit
} from '@/features/claude/model/claude'

defineProps<{ now: number; startIso: string | null; startInPast: boolean }>()

const when = defineModel<'now' | 'later'>('when', { required: true })
const startLocal = defineModel<string>('startLocal', { required: true })
const ceilingOn = defineModel<boolean>('ceilingOn', { required: true })
const ceiling = defineModel<number>('ceiling', { required: true })
const autoSwitchProvider = defineModel<boolean>('autoSwitchProvider', { required: true })
const model = defineModel<string>('model', { required: true })
const effort = defineModel<string>('effort', { required: true })
const skipPermissions = defineModel<boolean>('skipPermissions', { required: true })
const sessionKind = defineModel<string>('sessionKind', { required: true })
const parallelSessions = defineModel<string>('parallelSessions', { required: true })

// Two selects share a 300px column, so 'Account default' is shortened to fit; the heading says whose.
const shortDefault = (value: string, label: string): string => (value === 'default' ? 'Default' : label)
const MODEL_OPTIONS = CLAUDE_MODEL_CHOICES.map((value) => ({ value, label: shortDefault(value, claudeModelChoiceLabel(value)) }))
const EFFORT_OPTIONS = CLAUDE_EFFORT_CHOICES.map((value) => ({ value, label: shortDefault(value, claudeEffortChoiceLabel(value)) }))

const SESSION_VIEW_OPTIONS = [
  { value: 'TERMINAL', label: 'Terminal' },
  { value: 'CHAT', label: 'Chat (experimental)' }
]

const PARALLEL_OPTIONS = PARALLEL_SESSIONS_CHOICES.map((count) => ({
  value: String(count),
  label: count === 1 ? 'One at a time' : `${count} at once`
}))

const usageLimits = ref<readonly ClaudeUsageLimit[]>([])

/** The windows the server checks the ceiling against: session, weekly, and the model's own week. */
const watchedWindows = computed(() =>
  usageLimits.value.filter(
    (limit) =>
      limit.key === 'session' ||
      limit.key === 'weekly_all' ||
      (model.value !== 'default' && limit.key === `weekly_${model.value}`)
  )
)

/** The gauge is a guide, not a gate: without a reading it draws no windows rather than an error. */
async function loadUsage(): Promise<void> {
  try {
    const reading = await fetchClaudeUsage()
    usageLimits.value = reading.status === 'OK' ? reading.limits : []
  } catch {
    usageLimits.value = []
  }
}

onMounted(() => void loadUsage())
</script>

<template>
  <aside class="flex min-h-0 flex-col gap-6 border-t border-border px-5 py-4 @min-[44rem]/queue:overflow-y-auto @min-[44rem]/queue:border-l @min-[44rem]/queue:border-t-0">
    <section aria-labelledby="queue-when-heading">
      <h3 id="queue-when-heading" class="section-label mb-2">When</h3>
      <div class="relative flex gap-0.5 rounded-control border border-border bg-canvas p-0.5" role="radiogroup" aria-label="When the queue starts">
        <button
          v-for="choice in (['now', 'later'] as const)"
          :key="choice"
          type="button"
          role="radio"
          :aria-checked="when === choice"
          class="focus-ring h-7 flex-1 rounded-control text-small transition-colors"
          :class="when === choice ? 'bg-surface-raised text-text shadow-[0_1px_2px_rgb(0_0_0/0.4)]' : 'text-text-subtle hover:text-text'"
          :data-testid="`run-queue-when-${choice}`"
          @click="when = choice"
        >
          {{ choice === 'now' ? 'Now' : 'At a time' }}
        </button>
      </div>
      <div v-if="when === 'later'" class="mt-2.5">
        <label for="queue-start-at" class="sr-only">Start time</label>
        <input
          id="queue-start-at"
          v-model="startLocal"
          type="datetime-local"
          class="field h-(--spacing-control) w-full rounded-control px-3 font-mono text-small text-text [color-scheme:dark]"
          :aria-invalid="startInPast"
          data-testid="run-queue-start-at"
        />
        <p class="mt-1.5 text-caption" :class="startInPast ? 'text-danger' : 'text-text-subtle'">
          <template v-if="startInPast">That time has passed. Pick a later one.</template>
          <template v-else>In {{ formatResetIn(startIso, now) }}. Rekall has to be open then.</template>
        </p>
      </div>
    </section>

    <section aria-labelledby="queue-ceiling-heading">
      <div class="mb-1 flex items-center justify-between gap-2">
        <h3 id="queue-ceiling-heading" class="section-label">Usage ceiling</h3>
        <AppCheckbox v-model="ceilingOn" label="On" data-testid="run-queue-ceiling-on" />
      </div>
      <p class="mb-2 text-caption leading-relaxed text-text-muted">The ceiling is checked at launch and after completed steps.</p>
      <p v-if="ceilingOn && watchedWindows.length" class="mb-1 text-caption text-text-subtle">Claude Code account windows</p>
      <CeilingGauge v-if="ceilingOn" v-model="ceiling" :windows="watchedWindows" :now="now" />
      <div class="mt-3 border-t border-border pt-3">
        <AppCheckbox
          v-model="autoSwitchProvider"
          label="Switch providers at quota limits"
          described-by="queue-auto-switch-help queue-auto-switch-permissions"
          data-testid="run-queue-auto-switch"
        />
        <p id="queue-auto-switch-help" class="mt-1.5 text-caption leading-relaxed text-text-muted">
          The queue can switch to a provider with verified capacity. A confirmed hard quota can restart the unfinished
          step or task in the same folder, even with the ceiling off. The queue waits when it cannot verify capacity on any alternative.
        </p>
        <p id="queue-auto-switch-permissions" class="mt-1.5 text-caption leading-relaxed text-text-muted">
          Terminal sessions that ask for permission switch at checkpoints. Chat waits for a pending approval to resolve or the turn to end.
        </p>
      </div>
    </section>

    <section aria-labelledby="queue-shared-heading" class="flex flex-col gap-3" data-testid="run-queue-shared">
      <h3 id="queue-shared-heading" class="section-label">All providers</h3>
      <div>
        <label for="queue-session-view" class="mb-1 block text-caption text-text-subtle">Session view</label>
        <AppSelect id="queue-session-view" v-model="sessionKind" :options="SESSION_VIEW_OPTIONS" data-testid="run-queue-session-view" />
      </div>
      <div>
        <label for="queue-parallel" class="mb-1 block text-caption text-text-subtle">Parallel sessions</label>
        <AppSelect id="queue-parallel" v-model="parallelSessions" :options="PARALLEL_OPTIONS" data-testid="run-queue-parallel" />
        <p class="mt-1.5 text-caption leading-relaxed text-text-subtle" data-testid="run-queue-parallel-help">
          <template v-if="parallelSessions === '1'">Tasks run in turn, in the project's folder.</template>
          <template v-else>
            Each task works in a git worktree of its own, on a <span class="font-mono">rekall/&lt;task&gt;</span> branch.
            Tasks that depend on each other never run together. Nothing is merged for you.
          </template>
        </p>
      </div>
    </section>

    <section aria-labelledby="queue-claude-heading" class="flex flex-col gap-3" data-testid="run-queue-claude">
      <h3 id="queue-claude-heading" class="section-label">Claude Code settings</h3>
      <div class="grid grid-cols-2 gap-2">
        <div>
          <label for="queue-model" class="mb-1 block text-caption text-text-subtle">Fallback model</label>
          <AppSelect id="queue-model" v-model="model" :options="MODEL_OPTIONS" />
        </div>
        <div>
          <label for="queue-effort" class="mb-1 block text-caption text-text-subtle">Fallback effort</label>
          <AppSelect id="queue-effort" v-model="effort" :options="EFFORT_OPTIONS" />
        </div>
      </div>
      <p class="text-caption leading-relaxed text-text-muted">
        The model and effort here are for older entries without saved launch settings. New entries use what you confirm.
      </p>
      <div>
        <AppCheckbox v-model="skipPermissions" label="Skip permission prompts" data-testid="run-queue-skip" />
        <p class="mt-1.5 text-caption leading-relaxed" :class="skipPermissions ? 'text-text-subtle' : 'text-warn'">
          <template v-if="skipPermissions">Claude Code runs with <span class="font-mono">--dangerously-skip-permissions</span>.</template>
          <template v-else>Claude Code pauses for permission prompts.</template>
        </p>
      </div>
    </section>

  </aside>
</template>
