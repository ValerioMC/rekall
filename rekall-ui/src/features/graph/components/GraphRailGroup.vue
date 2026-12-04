<script setup lang="ts">
import type { DeploymentGraph } from '@/features/graph/model/deployment-graph'
import type { DeploymentGraphId } from '@/model/branded'

/** The project's deployment graphs, listed beside the one open. With none, the canvas is what invites the first. */
defineProps<{
  graphs: readonly DeploymentGraph[]
  selectedId: DeploymentGraphId | null
  settingUp: boolean
  loading: boolean
}>()

const emit = defineEmits<{ select: [id: DeploymentGraphId]; setup: [] }>()

function caption(graph: DeploymentGraph): string {
  const steps = graph.steps.length === 1 ? '1 step' : `${graph.steps.length} steps`
  return graph.problem ? `${steps} · can't run yet` : `${steps} · ready`
}
</script>

<template>
  <div class="flex flex-col gap-1" data-testid="rail-graphs">
    <div class="flex items-center justify-between pl-4 pr-1">
      <p class="eyebrow">
        Deployment graphs<span v-if="graphs.length" class="ml-1.5 text-text-subtle">{{ graphs.length }}</span>
      </p>
      <button
        type="button"
        class="key-quiet focus-ring grid size-6 place-items-center rounded-key"
        aria-label="New deployment graph"
        title="New deployment graph"
        data-testid="rail-new-graph"
        @click="emit('setup')"
      >
        <svg class="size-3.5" viewBox="0 0 14 14" fill="none" aria-hidden="true">
          <path d="M7 2.5v9M2.5 7h9" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
        </svg>
      </button>
    </div>

    <ul class="flex flex-col gap-1">
      <li v-if="settingUp">
        <span class="selected-row flex items-center rounded-control py-2 pl-4 pr-3 text-body text-text" aria-current="page">
          New graph
        </span>
      </li>
      <li v-for="graph in graphs" :key="graph.id">
        <button
          type="button"
          class="focus-ring flex w-full items-center gap-2.5 rounded-control py-2 pl-4 pr-3 text-left transition-colors"
          :class="selectedId === graph.id ? 'selected-row' : 'hover:bg-surface-raised'"
          :aria-current="selectedId === graph.id ? 'page' : undefined"
          :data-testid="`rail-graph-${graph.id}`"
          @click="emit('select', graph.id)"
        >
          <span class="min-w-0 flex-1">
            <span class="block truncate text-body text-text">{{ graph.title }}</span>
            <span class="block truncate text-caption" :class="graph.problem ? 'text-text-muted' : 'text-text-subtle'">
              {{ caption(graph) }}
            </span>
          </span>
        </button>
      </li>
    </ul>
    <p
      v-if="!graphs.length && !settingUp && !loading"
      class="px-4 text-caption text-text-subtle"
      data-testid="rail-graphs-empty"
    >
      None yet.
    </p>
  </div>
</template>
