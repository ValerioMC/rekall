<script setup lang="ts">
import { ref, watch } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import type { PrincipleSet } from '@/features/principles/model/principles'
import type { PrincipleId, PrincipleSetId } from '@/model/branded'

const props = defineProps<{
  sets: readonly PrincipleSet[]
  selectedSetId: PrincipleSetId | null
  selectedPrincipleId: PrincipleId | null
}>()

const emit = defineEmits<{
  selectAll: []
  selectSet: [setId: PrincipleSetId]
  selectPrinciple: [setId: PrincipleSetId, principleId: PrincipleId]
  newSet: []
}>()

const expanded = ref<Set<PrincipleSetId>>(new Set())

watch(
  () => props.selectedSetId,
  (id) => {
    if (id && !expanded.value.has(id)) {
      expanded.value = new Set([...expanded.value, id])
    }
  },
  { immediate: true }
)

function toggle(setId: PrincipleSetId): void {
  const next = new Set(expanded.value)
  if (next.has(setId)) next.delete(setId)
  else next.add(setId)
  expanded.value = next
}

function isExpanded(setId: PrincipleSetId): boolean {
  return expanded.value.has(setId)
}
</script>

<template>
  <nav
    class="flex w-64 shrink-0 flex-col border-r border-border bg-surface @max-[46rem]/principles:w-full @max-[46rem]/principles:border-b @max-[46rem]/principles:border-r-0"
    aria-label="Principle sets"
  >
    <div class="p-2.5 pb-1">
      <button
        type="button"
        class="focus-ring flat-control-feedback flex w-full cursor-pointer items-center gap-2 rounded-control px-2.5 py-2 text-left text-body font-medium transition-colors duration-(--motion-quick)"
        :class="
          selectedSetId === null
            ? 'bg-accent-soft text-accent-strong'
            : 'text-text-muted hover:bg-surface-hover hover:text-text'
        "
        data-testid="principles-all-sets"
        @click="emit('selectAll')"
      >
        <svg class="size-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M5 6h9M5 12h14M5 18h11M18 5v3" />
        </svg>
        <span class="min-w-0 flex-1 truncate">All sets</span>
        <span class="font-mono text-caption tabular-nums text-text-subtle">{{ sets.length }}</span>
      </button>
    </div>

    <div class="flex items-center justify-between gap-2 px-3.5 pb-2 pt-3">
      <h2 class="text-caption font-semibold uppercase tracking-wide text-text-subtle">Sets</h2>
      <AppButton size="sm" variant="secondary" data-testid="principles-new-set" @click="emit('newSet')">
        <svg class="size-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M12 5v14M5 12h14" />
        </svg>
        New set
      </AppButton>
    </div>

    <div class="min-h-0 flex-1 overflow-y-auto px-2.5 pb-3">
      <div v-for="set in sets" :key="set.id" class="mb-0.5" :data-testid="`rail-set-${set.id}`">
        <div
          class="flex items-center rounded-control transition-colors duration-(--motion-quick)"
          :class="
            selectedSetId === set.id && selectedPrincipleId === null
              ? 'bg-accent-soft text-accent-strong'
              : 'text-text hover:bg-surface-hover'
          "
        >
          <button
            type="button"
            class="focus-ring grid size-7 shrink-0 cursor-pointer place-items-center rounded-control text-text-subtle hover:text-text"
            :aria-expanded="isExpanded(set.id)"
            :aria-label="`${isExpanded(set.id) ? 'Collapse' : 'Expand'} ${set.name}`"
            :data-testid="`rail-toggle-${set.id}`"
            @click="toggle(set.id)"
          >
            <svg
              class="size-3.5 transition-transform duration-(--motion-quick) ease-out"
              :class="isExpanded(set.id) ? 'rotate-90' : ''"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.7"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M9 6l6 6-6 6" />
            </svg>
          </button>
          <button
            type="button"
            class="focus-ring flex min-w-0 flex-1 cursor-pointer items-center gap-2 py-1.5 pr-2.5 text-left text-body font-medium"
            :data-testid="`rail-open-set-${set.id}`"
            @click="emit('selectSet', set.id)"
          >
            <span class="min-w-0 flex-1 truncate">{{ set.name }}</span>
            <span class="font-mono text-caption tabular-nums text-text-subtle">{{ set.principles.length }}</span>
          </button>
        </div>

        <div v-if="isExpanded(set.id) && set.principles.length > 0" class="mt-0.5 space-y-0.5 pl-6">
          <button
            v-for="principle in set.principles"
            :key="principle.id"
            type="button"
            class="focus-ring flat-control-feedback block w-full cursor-pointer truncate rounded-control px-2.5 py-1.5 text-left text-small transition-colors duration-(--motion-quick)"
            :class="
              selectedPrincipleId === principle.id
                ? 'bg-accent-soft font-medium text-accent-strong'
                : 'text-text-muted hover:bg-surface-hover hover:text-text'
            "
            :data-testid="`rail-principle-${principle.id}`"
            @click="emit('selectPrinciple', set.id, principle.id)"
          >
            {{ principle.title }}
          </button>
        </div>
      </div>
    </div>
  </nav>
</template>
