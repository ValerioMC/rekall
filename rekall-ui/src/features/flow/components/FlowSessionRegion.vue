<script setup lang="ts">
import { computed } from 'vue'
import SessionProviderMark from '@/features/claude/components/SessionProviderMark.vue'
import { SESSION_PROVIDER_LABEL } from '@/features/claude/model/session-provider'
import type { SessionRegion } from '@/features/flow/lib/session-regions'

/**
 * The plate behind a session's steps on the flow canvas: a hairline frame with a header naming
 * the session, its provider and its progress. Pointer-transparent so dragging on it still pans.
 */
const props = defineProps<{
  region: SessionRegion
  /** This session is highlighted from the session bar. */
  focused: boolean
  /** Another session or departure is lit on the canvas. */
  quiet: boolean
}>()

const providerLabel = computed(() => (props.region.provider ? SESSION_PROVIDER_LABEL[props.region.provider] : null))

const tally = computed(() => {
  const { doneCount, totalCount } = props.region
  if (doneCount === totalCount && totalCount > 0) return `${totalCount}/${totalCount} done`
  if (doneCount > 0) return `${doneCount}/${totalCount}`
  return `${totalCount} ${totalCount === 1 ? 'step' : 'steps'}`
})

const ariaLabel = computed(() => {
  const parts = [`Session ${props.region.sessionNumber}`]
  if (props.region.part > 1) parts.push(`part ${props.region.part} of ${props.region.parts}`)
  if (providerLabel.value) parts.push(providerLabel.value)
  parts.push(tally.value)
  return parts.join(', ')
})
</script>

<template>
  <div
    class="flow-session-region pointer-events-none absolute overflow-hidden rounded-card border"
    :class="[focused && 'flow-session-region-focused', quiet && 'flow-session-region-quiet']"
    :style="{
      left: `${region.box.x}px`,
      top: `${region.box.y}px`,
      width: `${region.box.width}px`,
      height: `${region.box.height}px`,
      '--session-accent': region.accent
    }"
    role="img"
    :aria-label="ariaLabel"
    :data-session="region.sessionNumber"
    data-testid="flow-session-region"
  >
    <div
      class="flow-session-header flex h-7 items-center gap-2 border-b px-2.5 text-micro"
      data-testid="flow-session-region-header"
    >
      <span
        class="grid size-3.5 shrink-0 place-items-center rounded-full"
        :class="{
          'text-safe': region.standing === 'accepted',
          'text-session': region.standing === 'working' || region.standing === 'waiting'
        }"
        aria-hidden="true"
      >
        <svg v-if="region.standing === 'accepted'" class="size-3" viewBox="0 0 12 12" fill="none">
          <path d="M2.5 6.3l2.4 2.4 4.6-5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
        <span
          v-else-if="region.standing === 'working'"
          class="flow-session-orb-live size-2 rounded-full bg-session"
        />
        <span
          v-else-if="region.standing === 'waiting'"
          class="size-2 rounded-full border border-dashed border-session-strong bg-session/20"
        />
        <span v-else class="flow-session-dot size-2 rounded-full" />
      </span>

      <span class="truncate font-semibold text-text">
        Session {{ region.sessionNumber }}
        <span v-if="region.part > 1" class="font-normal text-text-subtle">· cont.</span>
      </span>

      <span
        v-if="region.provider"
        class="inline-flex shrink-0 items-center gap-1 text-text-muted"
        data-testid="flow-session-region-provider"
      >
        <SessionProviderMark :provider="region.provider" :size="11" />
        <span>{{ providerLabel }}</span>
      </span>

      <span
        class="ml-auto shrink-0 font-mono tabular-nums text-text-subtle"
        data-testid="flow-session-region-tally"
      >
        {{ tally }}
      </span>
    </div>
  </div>
</template>

<style scoped>
.flow-session-region {
  z-index: 0;
  border-color: color-mix(in srgb, var(--session-accent) 30%, var(--color-border));
  background: color-mix(in srgb, var(--session-accent) 4%, var(--color-surface));
  transition:
    opacity var(--motion-quick) ease,
    border-color var(--motion-quick) ease,
    background-color var(--motion-quick) ease;
}

.flow-session-region-focused {
  border-color: color-mix(in srgb, var(--session-accent) 72%, var(--color-border-strong));
  background: color-mix(in srgb, var(--session-accent) 8%, var(--color-surface));
}

.flow-session-region-quiet {
  opacity: 0.25;
}

.flow-session-header {
  border-color: color-mix(in srgb, var(--session-accent) 22%, var(--color-border));
  background: color-mix(in srgb, var(--session-accent) 9%, var(--color-surface));
}

.flow-session-dot {
  background: var(--session-accent);
}

.flow-session-orb-live {
  animation: session-breathe var(--motion-loop) ease-in-out infinite;
}

@keyframes session-breathe {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.4;
  }
}

:root[data-motion='reduced'] .flow-session-orb-live {
  animation: none;
}
</style>
