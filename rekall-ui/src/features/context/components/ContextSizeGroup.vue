<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import PrincipleSetList from '@/features/context/components/PrincipleSetList.vue'
import PrinciplesBar from '@/features/context/components/PrinciplesBar.vue'
import TaskGeneratedOutput from '@/features/tokens/components/TaskGeneratedOutput.vue'
import { useContextMotion } from '@/features/context/composables/useContextMotion'
import { useContextSize } from '@/features/context/composables/useContextSize'
import { contextShares } from '@/features/context/lib/context-shares'
import { principleBreakdown } from '@/features/context/lib/principle-breakdown'
import { compactCount } from '@/features/context/model/context'
import type { Task } from '@/features/catalog/model/catalog'

const props = defineProps<{ task: Task }>()

const MAX_ROWS = 5
const SEGMENT_TONES = [
  'var(--color-text-muted)', 'var(--color-text-subtle)', 'var(--color-border-field)',
  'var(--color-border-strong)', 'var(--color-border)'
] as const

const group = useTemplateRef<HTMLElement>('group')
const { size, failed } = useContextSize(() => props.task.id)
const shares = computed(() => (size.value ? contextShares(size.value, MAX_ROWS) : []))
const principles = computed(() => {
  const part = size.value?.parts.find((candidate) => candidate.pieces.length > 0)
  return part ? principleBreakdown(part) : null
})
const heaviestNote = computed(
  () => size.value?.parts.find((part) => part.label.startsWith('Note: ') && !part.reference) ?? null
)

useContextMotion(group, () => props.task.id, size, failed, MAX_ROWS)

function segmentWidth(percent: number, index: number): string {
  const adjustment = Number(index > 0) - (shares.value.length - 1) * percent / 100
  return `calc(${percent}% + ${adjustment} * var(--segment-gap))`
}
</script>

<template>
  <div ref="group" data-testid="context-group">
    <p v-if="failed" class="text-small text-text-subtle" data-testid="context-size">size unknown</p>
    <p v-else-if="!size" class="text-small text-text-subtle" data-testid="context-size">measuring…</p>
    <template v-else>
      <div class="rounded-control border border-border bg-surface-raised px-2.5 py-2">
        <p class="flex flex-wrap items-baseline justify-between gap-x-1.5 gap-y-1">
          <span class="text-caption text-text-muted">Estimated handoff</span>
          <span class="inline-flex shrink-0 items-baseline gap-1 whitespace-nowrap" data-testid="context-size" aria-live="polite" aria-atomic="true">
            <span class="inline-flex items-baseline gap-0.5 font-mono text-heading leading-tight font-medium tabular-nums text-text" data-context-figure>
              <span class="text-caption text-text-muted">≈</span> {{ compactCount(size.estimatedTokens) }}
            </span>{{ ' ' }}<span class="text-caption text-text-muted">tokens</span>
          </span>
        </p>
        <div v-if="shares.length" class="context-measure mt-2 flex h-1.5 overflow-hidden rounded-key bg-canvas" aria-hidden="true">
          <span
            v-for="(share, index) in shares"
            :key="share.key"
            class="context-segment relative block h-full min-w-0 overflow-hidden"
            :style="{ width: segmentWidth(share.percent, index), '--share-tone': SEGMENT_TONES[index] }"
            :data-context-key="share.key"
            data-context-segment
          />
        </div>
      </div>
      <div v-if="shares.length" class="mt-3 flex items-baseline justify-between gap-2 border-b border-border pb-1 text-caption text-text-subtle" aria-hidden="true">
        <span>Contributor</span>
        <span>Est. tokens</span>
      </div>
      <ul class="grid" aria-label="Context contributors" data-testid="context-size-parts">
        <li
          v-for="(share, index) in shares"
          :key="share.key"
          class="relative isolate grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-2 gap-y-1 border-b border-border pt-1.5 pb-2 text-caption text-text-muted"
          :style="{ '--share-tone': SEGMENT_TONES[index] }"
          :data-context-key="share.key"
          data-context-row
        >
          <span class="pointer-events-none absolute inset-y-px inset-x-0 -z-10 rounded-control bg-surface-hover opacity-0" data-context-wash aria-hidden="true" />
          <span class="min-w-0 wrap-anywhere" :title="share.label">
            {{ share.label }}
            <span v-if="share.reference" class="text-micro text-accent">reference</span>
          </span>
          <span class="justify-self-end whitespace-nowrap font-mono tabular-nums" data-context-value>≈ {{ compactCount(share.tokens) }}</span>
          <div v-if="share.part?.pieces.length && principles" class="col-span-2 grid min-w-0 gap-1">
            <PrinciplesBar :pieces="principles.bar" :summary="principles.summary" />
            <PrincipleSetList :rows="principles.rows" />
          </div>
          <span v-else class="col-span-2 h-0.5 overflow-hidden rounded-key bg-canvas" aria-hidden="true">
            <span
              class="context-fill block size-full origin-left"
              :style="{ transform: `scaleX(${share.percent / 100})` }"
              :data-context-key="share.key"
              data-context-fill
            />
          </span>
        </li>
      </ul>
      <p v-if="heaviestNote" class="mt-2.5 text-caption leading-relaxed text-text-subtle">
        A note most sessions do not need can go <span class="text-text">By reference</span> from its own pane.
      </p>
    </template>
    <TaskGeneratedOutput :task="task" />
  </div>
</template>

<style scoped>
.context-measure {
  --segment-gap: calc(var(--spacing) * 0.5);
}

.context-segment::before {
  content: '';
  position: absolute;
  inset: 0;
  background: var(--share-tone);
}

.context-segment + .context-segment::before {
  inset-inline-start: var(--segment-gap);
}

.context-fill {
  background: color-mix(in srgb, var(--share-tone), var(--color-text-muted) 24%);
}
</style>
