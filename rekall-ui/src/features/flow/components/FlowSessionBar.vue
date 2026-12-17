<script setup lang="ts">
import { computed } from 'vue'
import SessionProviderMark from '@/features/claude/components/SessionProviderMark.vue'
import { SESSION_PROVIDER_LABEL, type SessionProvider } from '@/features/claude/model/session-provider'
import { sessionAccent, sessionProviderOf } from '@/features/flow/lib/session-marks'
import type { StepFlow } from '@/features/flow/lib/step-flow'
import { sessionStanding, type SessionStanding } from '@/features/steps/lib/step-sessions'

/**
 * The sessions of the plan on the flow canvas: one segment per session (including Session 1).
 * Hovering or focusing a session lights its steps and region; clicking pins it and frames it.
 */
const props = defineProps<{
  flow: StepFlow
  fallbackProvider: SessionProvider | null
  pinnedSession: number | null
}>()

const emit = defineEmits<{
  hover: [sessionNumber: number | null]
  pick: [sessionNumber: number]
}>()

interface SessionItem {
  readonly number: number
  readonly provider: SessionProvider | null
  readonly providerLabel: string | null
  readonly accent: string
  readonly standing: SessionStanding
  readonly doneCount: number
  readonly totalCount: number
  readonly tally: string
}

const compact = computed(() => props.flow.sessions.length > 4)

const items = computed((): readonly SessionItem[] =>
  props.flow.sessions.map((session) => {
    const provider = sessionProviderOf(props.flow, session.number, props.fallbackProvider)
    const doneCount = session.steps.filter((step) => step.state === 'DONE').length
    const totalCount = session.steps.length
    const tally = doneCount > 0 ? `${doneCount}/${totalCount}` : `${totalCount}`
    return {
      number: session.number,
      provider,
      providerLabel: provider ? SESSION_PROVIDER_LABEL[provider] : null,
      accent: sessionAccent(session.number),
      standing: sessionStanding(session.steps),
      doneCount,
      totalCount,
      tally
    }
  })
)

function itemLabel(item: SessionItem): string {
  const parts = [`Session ${item.number}`]
  if (item.providerLabel) parts.push(item.providerLabel)
  parts.push(`${item.doneCount} of ${item.totalCount} done`)
  if (props.pinnedSession === item.number) parts.push('focused, click to show all')
  return parts.join(', ')
}
</script>

<template>
  <div
    v-if="items.length > 0"
    class="inline-flex h-8 max-w-full items-center divide-x divide-border overflow-x-auto rounded-card border border-border bg-surface shadow-raised"
    role="group"
    aria-label="Plan sessions"
    data-testid="flow-session-bar"
  >
    <button
      v-for="item in items"
      :key="item.number"
      type="button"
      class="flow-session-key focus-ring-inset flex h-full shrink-0 cursor-pointer items-center gap-1.5 px-2.5 text-caption transition-colors duration-(--motion-quick) first:rounded-l-card last:rounded-r-card"
      :class="
        pinnedSession === item.number
          ? 'bg-surface-raised text-text'
          : 'text-text-muted hover:bg-surface-hover hover:text-text'
      "
      :style="{ '--session-accent': item.accent }"
      :aria-pressed="pinnedSession === item.number"
      :aria-label="itemLabel(item)"
      :data-session="item.number"
      data-testid="flow-session-pill"
      @pointerenter="emit('hover', item.number)"
      @pointerleave="emit('hover', null)"
      @focus="emit('hover', item.number)"
      @blur="emit('hover', null)"
      @click="emit('pick', item.number)"
    >
      <span
        class="flow-session-swatch size-2 shrink-0 rounded-full"
        :class="item.standing === 'working' && 'flow-session-swatch-live'"
        aria-hidden="true"
      />
      <SessionProviderMark
        v-if="item.provider"
        :provider="item.provider"
        :size="11"
        class="shrink-0"
      />
      <span class="whitespace-nowrap font-medium">
        {{ compact ? `S${item.number}` : `Session ${item.number}` }}
      </span>
      <span class="font-mono text-micro tabular-nums text-text-subtle">
        {{ item.tally }}
      </span>
    </button>
  </div>
</template>

<style scoped>
.flow-session-swatch {
  background: var(--session-accent);
}

.flow-session-swatch-live {
  background: var(--color-session);
  animation: session-pill-breathe var(--motion-loop) ease-in-out infinite;
}

@keyframes session-pill-breathe {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.4;
  }
}

:root[data-motion='reduced'] .flow-session-swatch-live {
  animation: none;
}
</style>
