<script setup lang="ts">
import { identityHue } from '@/common/identity'
import { formatDuration } from '@/common/format/duration'
import type { Company } from '@/features/catalog/model/catalog'
import type { CompanyId } from '@/model/branded'

/** Which companies the Time pane counts, each ticked unless left out, with what it tracked in the stretch on screen. */
defineProps<{
  companies: readonly Company[]
  excluded: ReadonlySet<CompanyId>
  seconds: ReadonlyMap<CompanyId, number>
}>()

defineEmits<{ toggle: [id: CompanyId] }>()
</script>

<template>
  <h2 class="px-2.5 pb-1 pt-3.5 text-caption font-medium text-text-subtle">Companies in this period</h2>
  <label
    v-for="company in companies"
    :key="company.id"
    class="flex h-(--spacing-control) cursor-pointer items-center gap-2.5 rounded-control px-2.5 transition-colors duration-(--motion-quick) hover:bg-surface"
    data-testid="time-company"
  >
    <input
      type="checkbox"
      class="focus-ring size-3.5 shrink-0 accent-accent"
      :checked="!excluded.has(company.id)"
      @change="$emit('toggle', company.id)"
    />
    <span class="size-2 shrink-0 rounded-full" :style="{ background: identityHue(company.id).base }" aria-hidden="true" />
    <span class="min-w-0 flex-1 truncate text-text">{{ company.name }}</span>
    <span class="font-mono text-caption tabular-nums text-text-subtle">{{ formatDuration(seconds.get(company.id) ?? 0) }}</span>
  </label>
</template>
