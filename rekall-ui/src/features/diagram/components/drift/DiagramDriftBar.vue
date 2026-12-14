<script setup lang="ts">
import { computed } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import { baseOf } from '@/features/diagram/lib/source-label'
import { toneOf, type DriftTone } from '@/features/diagram/lib/link-drift'
import type { DiagramDrift } from '@/features/diagram/model/diagram'

/**
 * What the code did to a diagram since it was written, and the one action that answers it:
 * Update shifted lines when every link only moved, Reconcile when the code itself changed or the
 * walkthrough predates its written answer. While a session reconciles, it says so instead.
 */
const props = defineProps<{
  drift: DiagramDrift | null
  /** A walkthrough written before walkthroughs carried an answer and chapters. */
  outdatedFormat: boolean
  /** The anchors of the session reconciling this diagram now, or null. */
  reconcilingOn: string | null
  relinking: boolean
  refusal: string | null
}>()

const emit = defineEmits<{ relink: []; reconcile: []; watch: [] }>()

type BarState = 'reconciling' | 'outdated' | 'unverified' | 'shifted' | 'changed' | 'none'

const state = computed<BarState>(() => {
  if (props.reconcilingOn !== null) return 'reconciling'
  if (props.outdatedFormat) return 'outdated'
  if (props.drift?.status === 'UNVERIFIED') return 'unverified'
  if (props.drift?.status !== 'DRIFTED') return 'none'
  return props.drift.canRelinkLines ? 'shifted' : 'changed'
})

const since = computed(() => props.drift?.commitHash?.slice(0, 7) ?? null)
const movedLinks = computed(() => plural(props.drift?.driftedLinks.length ?? 0, 'link moved', 'links moved'))

function countOf(tone: DriftTone): number {
  return (props.drift?.driftedLinks ?? []).filter((link) => toneOf(link.kind) === tone).length
}

const shiftedFiles = computed(() => [...new Set((props.drift?.driftedLinks ?? []).map((link) => baseOf(link.file)))])

const changedSummary = computed(() => {
  const parts = [plural(countOf('changed'), 'cited span was edited', 'cited spans were edited'), plural(countOf('broken'), 'link points at code that is gone', 'links point at code that is gone')]
  return parts.filter((part) => part !== null).join(' and ')
})

function plural(count: number, one: string, many: string): string | null {
  if (count === 0) return null
  return `${count} ${count === 1 ? one : many}`
}
</script>

<template>
  <div v-if="state !== 'none'" class="drift-bar" :class="`is-${state}`" role="status" data-testid="drift-bar">
    <span class="drift-icon" aria-hidden="true">
      <span v-if="state === 'reconciling'" class="session-orb" />
      <svg v-else-if="state === 'shifted'" viewBox="0 0 16 16" class="size-3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2.5v11M4.5 10 8 13.5 11.5 10" /></svg>
      <svg v-else-if="state === 'unverified'" viewBox="0 0 16 16" class="size-3.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="5.5" /><path d="M6.4 6.3a1.7 1.7 0 0 1 3.2.8c0 1.1-1.6 1.4-1.6 2.4M8 11.2v.1" /></svg>
      <svg v-else-if="state === 'outdated'" viewBox="0 0 16 16" class="size-3.5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 2.5v11M13 2.5v11M3 5.5h8M11 4l2 1.5L11 7M13 10.5H5M5 9l-2 1.5L5 12" /></svg>
      <svg v-else viewBox="0 0 16 16" class="size-3.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2.5 14 13H2Z" /><path d="M8 6.5v3M8 11.3v.2" /></svg>
    </span>

    <p class="min-w-[240px] flex-1 text-small leading-snug text-text-muted">
      <template v-if="state === 'reconciling'">
        <b class="font-medium text-text">Reconciling with the current code.</b>
        <span class="block text-caption text-text-subtle">A session on <span class="font-mono">{{ reconcilingOn }}</span> reads what moved and replaces this diagram in place. It updates here when the session finishes.</span>
      </template>
      <template v-else-if="state === 'outdated'">
        <b class="font-medium text-text">Written before walkthroughs answered their question.</b>
        <span class="block text-caption text-text-subtle">It has no written answer and no chapters. Reconcile rewrites it from the current code and keeps its question.</span>
      </template>
      <template v-else-if="state === 'unverified' && since === null">
        <b class="font-medium text-text">Written over code nobody had committed.</b>
        <span class="block text-caption text-text-subtle">There is no commit to check its links against, so a later change to that code would go unnoticed. Commit the code, then reconcile so the walkthrough records the commit it matches.</span>
      </template>
      <template v-else-if="state === 'unverified'">
        <b class="font-medium text-text">Its links cannot be checked.</b>
        <span class="block text-caption text-text-subtle">Rekall cannot read the project folder's history at <span class="font-mono">{{ since }}</span>. Reconcile from the code as it stands to check them again.</span>
      </template>
      <template v-else-if="state === 'shifted'">
        <b class="font-medium text-text">{{ movedLinks }} to new lines</b>
        in <span class="font-mono">{{ shiftedFiles.join(', ') }}</span><template v-if="since"> since <span class="font-mono">{{ since }}</span></template>.
        <span class="block text-caption text-text-subtle">Code was added or removed above them; the cited lines and their symbols are unchanged. Updating the lines needs no session.</span>
      </template>
      <template v-else>
        <b class="font-medium text-text">The code changed</b><template v-if="since"> since <span class="font-mono">{{ since }}</span></template>: {{ changedSummary }}.
        <span class="block text-caption text-text-subtle">The steps that cite it may no longer describe the code. A session has to read the new code.</span>
      </template>
      <span v-if="refusal && state === 'shifted'" class="mt-1 block text-caption text-warn" data-testid="drift-refusal">{{ refusal }}</span>
    </p>

    <AppButton v-if="state === 'reconciling'" size="sm" variant="secondary" data-testid="drift-watch" @click="emit('watch')">Watch session</AppButton>
    <template v-else>
      <AppButton size="sm" :variant="state === 'shifted' || state === 'unverified' ? 'secondary' : 'primary'" data-testid="drift-reconcile" @click="emit('reconcile')">Reconcile</AppButton>
      <AppButton v-if="state === 'shifted'" size="sm" variant="primary" :loading="relinking" data-testid="drift-relink" @click="emit('relink')">Update shifted lines</AppButton>
    </template>
  </div>
</template>

<style scoped>
.drift-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
  padding: 8px 16px;
  border-bottom: 1px solid var(--color-border);
  background: var(--color-surface);
}

.drift-icon {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 22px;
  height: 22px;
  border-radius: 999px;
  color: var(--color-warn);
  background: var(--color-warn-soft);
}

.is-outdated .drift-icon {
  color: var(--color-text-muted);
  background: var(--color-surface-raised);
}

.is-reconciling .drift-icon {
  background: transparent;
}

.session-orb {
  width: 10px;
  height: 10px;
  border-radius: 999px;
  background: var(--color-session);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-session) 18%, transparent);
  animation: orb-breathe var(--motion-loop) ease-in-out infinite;
}

@keyframes orb-breathe {
  50% {
    opacity: 0.45;
  }
}

:root[data-motion='reduced'] .session-orb {
  animation: none;
}
</style>
