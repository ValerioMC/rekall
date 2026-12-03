<script setup lang="ts">
import AppButton from '@/components/ui/AppButton.vue'
import { computed, ref } from 'vue'
import { formatResetIn } from '@/common/format/countdown'
import { relativeTime } from '@/common/format/relative-time'
import type { AccountUsageReading } from '@/composables/useAccountUsageReading'
import SessionProviderMark from '@/features/claude/components/SessionProviderMark.vue'
import type { SessionProvider } from '@/features/claude/model/session-provider'
import { usePreferencesStore } from '@/features/settings/store/preferences.store'
import type { UsageLimit, UsageSeverity } from '@/model/account-usage'

const props = defineProps<{
  provider: SessionProvider
  reading: AccountUsageReading
}>()

const providers = {
  CLAUDE: {
    name: 'Claude',
    cli: 'Claude Code',
    source: 'Anthropic',
    unavailable: 'Anthropic could not be reached. The meter checks again every five minutes while the console is on screen, and when the window comes back to the front.'
  },
  CODEX: {
    name: 'Codex',
    cli: 'Codex',
    source: 'Codex',
    unavailable: 'Codex account limits are unavailable. Check that the Codex CLI is signed in with ChatGPT.'
  },
  ANTIGRAVITY: {
    name: 'Antigravity',
    cli: 'Antigravity',
    source: 'Antigravity',
    unavailable: 'Antigravity account limits are unavailable. Check that the Antigravity CLI (agy) is signed in.'
  }
} as const

const account = computed(() => providers[props.provider])
const title = computed(() => account.value.name + ' usage')

const DIAL_ARC = 'M 3.9 23 A 14 14 0 1 1 28.1 23'

const open = ref(false)
const trigger = ref<HTMLButtonElement | null>(null)
const preferences = usePreferencesStore()

const { now, usage, lastReadAt, reading, state, blank, waiting, waitLabel, load } = props.reading

const limits = computed(() => usage.value?.limits ?? [])
const session = computed(() => usage.value?.primary ?? null)

const TEXT: Readonly<Record<UsageSeverity, string>> = {
  NORMAL: 'text-anchor',
  WARNING: 'text-warn',
  CRITICAL: 'text-danger'
}
const FILL: Readonly<Record<UsageSeverity, string>> = {
  NORMAL: 'bg-anchor',
  WARNING: 'bg-warn',
  CRITICAL: 'bg-danger'
}
const STROKE: Readonly<Record<UsageSeverity, string>> = {
  NORMAL: 'stroke-text-muted',
  WARNING: 'stroke-warn',
  CRITICAL: 'stroke-danger'
}

/** The server's reading, raised to a warning once the session passes the percentage chosen in Settings. */
const severity = computed<UsageSeverity>(() => {
  const reading = session.value
  if (!reading) return 'NORMAL'
  return reading.severity === 'NORMAL' && reading.percent >= preferences.usageWarningPercent ? 'WARNING' : reading.severity
})

const dialLimit = computed(() => (state.value === 'ok' ? session.value : null))
const dialPercent = computed(() => Math.min(100, Math.max(0, dialLimit.value?.percent ?? 0)))

function percentLabel(limit: UsageLimit): string {
  return `${Math.round(limit.percent)}%`
}

function resetLabel(limit: UsageLimit): string {
  const left = formatResetIn(limit.resetsAt, now.value)
  return left ? `resets in ${left}` : 'no scheduled reset'
}

const figuresAge = computed(() => (usage.value?.fetchedAt ? relativeTime(usage.value.fetchedAt, now.value) : ''))

const checkedLabel = computed(() =>
  lastReadAt.value ? `Checked ${relativeTime(lastReadAt.value, now.value)}` : ''
)

const triggerLabel = computed(() => {
  if (state.value === 'reading') return `${title.value}: taking a reading`
  if (state.value === 'signed-out') return `${title.value}: sign in to ${account.value.cli}. Check again`
  if (state.value === 'rate-limited')
    return `${title.value}: ${account.value.source} asked to wait, next reading in ${waitLabel.value}`
  if (state.value === 'offline') return `${title.value}: no reading. Check again`
  const current = session.value
  if (!current) return title.value
  const left = formatResetIn(current.resetsAt, now.value)
  return `${account.value.name} session at ${percentLabel(current)}${left ? `, resets in ${left}` : ''}`
})

/** With a figure the trigger opens the detail; without one, it goes and gets a figure. */
function onTrigger(): void {
  if (blank.value) {
    open.value = true
    if (!waiting.value) void load(true)
    return
  }
  open.value = !open.value
}

function checkAgain(): void {
  if (!waiting.value) void load(true)
}

function close(): void {
  open.value = false
}

function onFocusOut(event: FocusEvent): void {
  const host = event.currentTarget
  if (host instanceof HTMLElement) {
    const focusStayedInside = event.relatedTarget instanceof Node && host.contains(event.relatedTarget)
    if (focusStayedInside || host.matches(':hover')) return
  }
  close()
}

function dismiss(): void {
  trigger.value?.focus()
  close()
}
</script>

<template>
  <div
    class="account-usage-meter relative"
    :data-testid="`${provider.toLowerCase()}-usage`"
    :data-state="state"
    @mouseenter="open = true"
    @mouseleave="close"
    @focusin="open = true"
    @focusout="onFocusOut"
    @keydown.esc.stop="dismiss"
  >
    <button
      ref="trigger"
      type="button"
      class="flat-control-feedback focus-ring flex h-8 w-10 cursor-pointer items-center justify-center rounded-control hover:bg-surface-hover @max-[30rem]:w-9"
      :aria-label="triggerLabel"
      :aria-expanded="open"
      :aria-busy="reading"
      @click="onTrigger"
    >
      <span class="relative flex size-8 justify-center pt-1.5" aria-hidden="true">
        <svg class="absolute inset-0 size-full" viewBox="0 0 32 32" fill="none" stroke-width="1.75" stroke-linecap="round">
          <path
            :d="DIAL_ARC"
            pathLength="100"
            :class="!dialLimit && !reading ? 'stroke-text-subtle' : 'stroke-border'"
            :stroke-dasharray="!dialLimit && !reading ? '1 8' : undefined"
          />
          <path
            v-if="dialPercent > 0 && !reading"
            :d="DIAL_ARC"
            pathLength="100"
            class="transition-[stroke-dashoffset] duration-(--motion-slow)"
            :class="STROKE[severity]"
            data-testid="usage-progress"
            stroke-dasharray="100"
            :stroke-dashoffset="100 - dialPercent"
          />
          <path
            v-else-if="reading"
            :d="DIAL_ARC"
            pathLength="100"
            class="ring-sweep stroke-text-muted"
            data-testid="usage-sweep"
            stroke-dasharray="24 76"
          />
        </svg>
        <SessionProviderMark :provider="provider" :size="13" />
        <span
          class="absolute inset-x-0 bottom-0 text-center text-micro leading-none font-medium tabular-nums"
          :class="dialLimit ? (severity === 'NORMAL' ? 'text-text' : TEXT[severity]) : 'text-text-subtle'"
        >
          {{ dialLimit ? percentLabel(dialLimit) : '—' }}
        </span>
      </span>
    </button>

    <Transition name="popover" @before-leave="(element) => element.setAttribute('inert', '')">
      <div v-if="open" class="absolute right-0 top-full z-(--z-overlay) w-[264px] origin-top-right pt-2">
        <div
          class="rounded-card border border-border-strong bg-surface-raised p-3 shadow-modal"
          role="group"
          :aria-label="title"
        >
        <div class="mb-2.5 flex items-center justify-between gap-2">
          <p class="eyebrow flex items-center gap-1.5">
            <span class="h-2.5 w-[3px] shrink-0 rounded-full bg-anchor" aria-hidden="true" />
            {{ title }}
          </p>
          <AppButton
            v-if="state === 'ok'"
            variant="quiet"
            size="sm"
            data-testid="usage-check-again"
            :disabled="reading || waiting"
            @click="checkAgain"
          >
            {{ reading ? 'Checking…' : 'Check again' }}
          </AppButton>
        </div>

        <p
          v-if="state === 'ok' && waiting"
          class="mb-3 rounded-control border border-warn/40 bg-warn/10 px-2 py-1.5 text-caption leading-relaxed text-text-muted"
          data-testid="usage-hold"
        >
          Figures from {{ figuresAge }}. {{ account.source }} asked this machine to wait; the next reading can
          be taken in {{ waitLabel }}.
        </p>

        <ul v-if="state === 'ok'" class="flex flex-col gap-3">
          <li v-for="limit in limits" :key="limit.key" class="flex flex-col gap-1.5">
            <div class="flex items-baseline justify-between gap-2">
              <span class="text-small text-text-muted">{{ limit.label }}</span>
              <span class="font-mono text-small tabular-nums" :class="TEXT[limit.severity]">
                {{ percentLabel(limit) }}
              </span>
            </div>
            <div class="h-1.5 w-full overflow-hidden rounded-full bg-border">
              <span
                class="block h-full rounded-full transition-[width] duration-(--motion-slow)"
                :class="FILL[limit.severity]"
                :style="{ width: `${Math.min(100, Math.max(2, limit.percent))}%` }"
              />
            </div>
            <span class="font-mono text-micro text-text-subtle">{{ resetLabel(limit) }}</span>
          </li>
        </ul>

        <p v-else-if="state === 'reading'" class="text-small leading-relaxed text-text-subtle">
          Taking a reading from {{ account.source }}.
        </p>

        <template v-else>
          <p class="text-small leading-relaxed text-text-subtle">
            <template v-if="state === 'signed-out'">
              No valid {{ account.cli }} login was found. Open a {{ account.cli }} terminal, which signs in or
              refreshes the token, then check again.
            </template>
            <template v-else-if="state === 'rate-limited'">
              {{ account.source }} asked this machine to wait before reading usage again. The meter will take
              the next reading in {{ waitLabel }}; asking sooner only extends the wait.
            </template>
            <template v-else>
              {{ account.unavailable }}
            </template>
          </p>
          <div class="mt-3 flex items-center justify-between gap-2">
            <span class="font-mono text-micro text-text-subtle">{{ checkedLabel }}</span>
            <button
              v-if="state !== 'rate-limited'"
              type="button"
              class="key-quiet focus-ring inline-flex h-7 items-center gap-1.5 rounded-key px-2.5 text-small disabled:opacity-50"
              data-testid="usage-check-again"
              :disabled="reading"
              @click="checkAgain"
            >
              {{ reading ? 'Checking…' : 'Check again' }}
            </button>
          </div>
        </template>
        </div>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.ring-sweep {
  stroke-dashoffset: -38;
}

@media (prefers-reduced-motion: no-preference) {
  :root:not([data-motion='reduced']) .ring-sweep {
    animation: ring-sweep 1.2s linear infinite;
  }
}

@keyframes ring-sweep {
  from {
    stroke-dashoffset: 24;
  }
  to {
    stroke-dashoffset: -76;
  }
}
</style>
