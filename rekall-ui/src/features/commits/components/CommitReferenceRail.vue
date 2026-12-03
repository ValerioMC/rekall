<script setup lang="ts">
import { computed, ref } from 'vue'
import CommitReferenceList from '@/features/commits/components/CommitReferenceList.vue'
import type { CommitReference } from '@/features/commits/model/commitReference'

/** The Git group's commits: a summary line that opens the full list in place, under the sidebar's own scroll and none of its own. */
const props = defineProps<{
  references: readonly CommitReference[]
}>()

const expanded = ref(false)

const latest = computed(() => props.references[0] ?? null)
const railNodes = computed(() => props.references.slice(0, 6))
const overflowCount = computed(() => props.references.length - railNodes.value.length)
const inContextCount = computed(() => props.references.filter((reference) => reference.inContext).length)
const countLabel = computed(() => `${props.references.length} commit${props.references.length === 1 ? '' : 's'}`)
</script>

<template>
  <div class="min-w-0" data-testid="commit-rail">
    <button
      type="button"
      class="focus-ring group/rail grid w-full min-w-0 grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-x-2 gap-y-0.5 rounded-control px-1.5 py-1 text-left transition-colors hover:bg-surface-raised"
      :aria-expanded="expanded"
      data-testid="commit-rail-toggle"
      @click="expanded = !expanded"
    >
      <span class="flex shrink-0 items-center" aria-hidden="true">
        <span
          v-for="(reference, index) in railNodes"
          :key="reference.id"
          class="size-2.5 shrink-0 rounded-full border transition-colors"
          :class="
            reference.inContext
              ? 'border-anchor bg-anchor'
              : 'border-border-strong bg-canvas group-hover/rail:border-accent'
          "
          :style="index > 0 ? { marginLeft: '-5px' } : undefined"
          :data-in-context="reference.inContext ? 'true' : 'false'"
          data-testid="commit-rail-node"
        />
        <span v-if="overflowCount > 0" class="ml-1.5 shrink-0 font-mono text-micro text-text-subtle">+{{ overflowCount }}</span>
      </span>

      <span class="min-w-0 truncate text-small font-medium text-text">{{ countLabel }}</span>

      <span
        v-if="inContextCount > 0"
        class="shrink-0 whitespace-nowrap text-caption text-anchor"
        data-testid="commit-rail-context-count"
      >
        {{ inContextCount }} in context
      </span>

      <svg
        class="col-start-4 size-3 shrink-0 text-text-subtle transition-transform duration-(--motion-quick)"
        :class="expanded && 'rotate-90'"
        viewBox="0 0 12 12"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="m4.2 2.4 3.6 3.6-3.6 3.6"
          stroke="currentColor"
          stroke-width="1.3"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>

      <span class="col-span-4 flex min-w-0 gap-1.5 text-caption text-text-muted" data-testid="commit-rail-latest">
        <span class="shrink-0 font-mono text-micro leading-[18px] text-accent">{{ latest?.commitHash.slice(0, 7) }}</span>
        <span class="min-w-0 truncate">{{ latest?.comment }}</span>
      </span>
    </button>

    <div
      class="grid transition-[grid-template-rows] duration-(--motion-move) ease-out"
      :class="expanded ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'"
    >
      <div class="overflow-hidden" data-testid="commit-rail-panel">
        <div
          class="pb-1 pt-0.5 transition-opacity duration-(--motion-move)"
          :class="expanded ? 'opacity-100' : 'opacity-0'"
        >
          <CommitReferenceList :references="references" show-step-tag />
        </div>
      </div>
    </div>
  </div>
</template>
