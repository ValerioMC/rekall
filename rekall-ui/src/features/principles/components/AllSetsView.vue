<script setup lang="ts">
import { formatCount, setCharacters } from '@/features/principles/lib/principle-copy'
import type { PrincipleSet } from '@/features/principles/model/principles'
import type { PrincipleSetId } from '@/model/branded'

defineProps<{
  sets: readonly PrincipleSet[]
}>()

const emit = defineEmits<{
  selectSet: [setId: PrincipleSetId]
}>()
</script>

<template>
  <section class="flex min-h-0 min-w-0 flex-1 flex-col bg-canvas" aria-label="All sets">
    <header class="shrink-0 border-b border-border px-6 py-4">
      <h2 class="text-heading font-semibold tracking-[-0.015em] text-text">All sets</h2>
      <p class="mt-1 text-small text-text-muted">
        How code must be written. A project receives, in every session, the full text of each principle it uses.
      </p>
    </header>

    <div class="min-h-0 flex-1 overflow-y-auto px-6 py-4">
      <div class="overflow-hidden rounded-card border border-border bg-surface">
        <div
          class="grid grid-cols-[minmax(0,1fr)_5.5rem_6rem_minmax(8rem,14rem)] items-center gap-4 border-b border-border bg-canvas px-4 py-2 text-caption font-medium text-text-subtle @max-[42rem]/principles:grid-cols-[minmax(0,1fr)_5rem]"
        >
          <span>Set</span>
          <span class="text-right">Principles</span>
          <span class="text-right @max-[42rem]/principles:hidden">Characters</span>
          <span class="@max-[42rem]/principles:hidden">Used by</span>
        </div>

        <button
          v-for="set in sets"
          :key="set.id"
          type="button"
          class="focus-ring flat-control-feedback grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_5.5rem_6rem_minmax(8rem,14rem)] items-center gap-4 border-b border-border px-4 py-3 text-left transition-colors duration-(--motion-quick) last:border-b-0 hover:bg-surface-hover @max-[42rem]/principles:grid-cols-[minmax(0,1fr)_5rem]"
          :data-testid="`all-sets-row-${set.id}`"
          @click="emit('selectSet', set.id)"
        >
          <span class="min-w-0">
            <span class="block truncate text-body font-semibold text-text">{{ set.name }}</span>
            <span v-if="set.description" class="mt-0.5 block truncate text-small text-text-muted">
              {{ set.description }}
            </span>
          </span>
          <span class="text-right font-mono text-small tabular-nums text-text-muted">
            {{ formatCount(set.principles.length) }}
          </span>
          <span class="text-right font-mono text-small tabular-nums text-text-muted @max-[42rem]/principles:hidden">
            {{ formatCount(setCharacters(set)) }}
          </span>
          <span class="truncate text-small @max-[42rem]/principles:hidden">
            <span v-if="set.usedBy.length > 0" class="text-text-muted">
              {{ set.usedBy.map((use) => use.projectTitle).join(', ') }}
            </span>
            <span v-else class="italic text-text-subtle">Not used yet</span>
          </span>
        </button>
      </div>
    </div>
  </section>
</template>
