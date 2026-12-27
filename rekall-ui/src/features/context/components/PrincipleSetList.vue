<script setup lang="ts">
import type { SetRow } from '@/features/context/lib/principle-breakdown'

defineProps<{ rows: readonly SetRow[] }>()
</script>

<template>
  <details class="group/sets min-w-0" data-testid="principle-sets">
    <summary class="-mx-1.5 flex min-h-6 cursor-pointer list-none items-center justify-between rounded-control px-1.5 transition-colors group-open/sets:bg-surface-raised group-open/sets:text-text hover:bg-surface-raised hover:text-text [&::-webkit-details-marker]:hidden">
      All {{ rows.length }} sets
      <span class="size-1.5 rotate-45 border-r border-b border-text-subtle group-open/sets:rotate-225" aria-hidden="true" />
    </summary>
    <ul class="sets mt-1 overflow-y-auto overscroll-contain rounded-key focus-visible:outline-offset-0" tabindex="0" aria-label="Every set of principles">
      <li
        v-for="row in rows"
        :key="row.key"
        class="grid h-5.5 grid-cols-[--spacing(2)_minmax(0,1fr)_auto_--spacing(9)] items-center gap-1.5"
        :class="{ 'pl-3': row.nested }"
        :title="row.stepTitle ?? undefined"
        data-testid="principle-set"
      >
        <span class="size-2 rounded-key" :class="row.loads ? 'bg-text-muted' : 'ring-1 ring-border-field ring-inset'" aria-hidden="true" />
        <span class="truncate" :class="!row.loads ? 'text-text-subtle' : row.nested ? 'text-text-muted' : 'text-text'">{{ row.name }}</span>
        <span class="whitespace-nowrap text-text-subtle">
          {{ row.why }}<span v-if="!row.loads" class="sr-only">not named, does not load</span>
        </span>
        <span class="text-right font-mono tabular-nums" :class="{ 'text-text-subtle': !row.loads }">{{ row.amount }}</span>
      </li>
    </ul>
  </details>
</template>

<style scoped>
.sets {
  max-height: calc(var(--spacing) * 55);
}
</style>
