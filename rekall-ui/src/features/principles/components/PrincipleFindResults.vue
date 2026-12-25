<script setup lang="ts">
import type { PrincipleHit } from '@/features/principles/lib/principle-find'
import type { PrincipleId, PrincipleSetId } from '@/model/branded'

defineProps<{ hits: readonly PrincipleHit[] }>()

const emit = defineEmits<{ open: [setId: PrincipleSetId, principleId: PrincipleId] }>()
</script>

<template>
  <div>
    <ul v-if="hits.length > 0" class="overflow-hidden rounded-card border border-border bg-surface" data-testid="find-results">
      <li v-for="hit in hits" :key="hit.id" class="border-t border-border first:border-t-0">
        <button
          type="button"
          class="hit focus-ring-inset flat-control-feedback w-full text-left hover:bg-surface-raised"
          :data-testid="`find-hit-${hit.id}`"
          @click="emit('open', hit.setId, hit.id)"
        >
          <span class="flex flex-wrap content-start items-center gap-x-1.5 gap-y-1 text-small text-text-subtle">
            <span class="font-medium text-text">{{ hit.language }}</span>
            <template v-if="hit.framework">
              <span aria-hidden="true">›</span>
              <span class="font-medium text-text">{{ hit.framework }}</span>
            </template>
            <span class="rounded-key border border-border-strong px-2 text-text">{{ hit.topic }}</span>
          </span>
          <span class="min-w-0">
            <span class="block font-medium text-text">
              <template v-for="(run, index) in hit.title" :key="index">
                <mark v-if="run.match">{{ run.text }}</mark>
                <template v-else>{{ run.text }}</template>
              </template>
            </span>
            <span class="block text-small text-text-muted">
              <template v-for="(run, index) in hit.snippet" :key="index">
                <mark v-if="run.match">{{ run.text }}</mark>
                <template v-else>{{ run.text }}</template>
              </template>
            </span>
          </span>
        </button>
      </li>
    </ul>
    <p class="mt-1.5 text-caption text-text-subtle">
      The projects’ own principles are read in each project’s Principles tab.
    </p>
  </div>
</template>

<style scoped>
.hit {
  display: grid;
  grid-template-columns: 260px minmax(0, 1fr);
  gap: 16px;
  padding: 10px 18px;
}

mark {
  border-bottom: 1px solid var(--color-text);
  background: var(--color-surface-hover);
  color: var(--color-text);
}

@container principles (width < 39rem) {
  .hit {
    grid-template-columns: minmax(0, 1fr);
    gap: 4px;
  }
}
</style>
