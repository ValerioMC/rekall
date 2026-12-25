<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { coverageOf, useMarksOf } from '@/features/principles/lib/principle-library'
import type { PrincipleSet, PrincipleTopic } from '@/features/principles/model/principles'

const props = defineProps<{ set: PrincipleSet; topics: readonly PrincipleTopic[] }>()

const coverage = computed(() => coverageOf(props.set, props.topics))
const marks = computed(() => useMarksOf(props.set))
const to = computed(() => ({ name: 'principles', params: { setId: props.set.id } }))
</script>

<template>
  <span class="namecell">
    <slot name="lead" />
    <span class="min-w-0">
      <RouterLink :to="to" class="name focus-ring rounded-key" :data-testid="`shelf-open-${set.id}`">{{ set.name }}</RouterLink>
      <em v-if="set.description" class="block truncate text-small not-italic text-text-subtle">{{ set.description }}</em>
    </span>
  </span>
  <span class="coverage" :style="{ gridTemplateColumns: `repeat(${topics.length}, minmax(0, 1fr))` }">
    <RouterLink
      v-for="entry in coverage"
      :key="entry.topic.id"
      :to="to"
      class="square focus-ring"
      :class="`n${Math.min(entry.count, 3)}`"
      :title="`${entry.topic.name}: ${entry.count || 'empty'}`"
      :data-testid="`coverage-${set.id}-${entry.topic.id}`"
    >
      <span aria-hidden="true">{{ entry.count || '' }}</span>
      <span class="sr-only">{{ entry.topic.name }} {{ entry.count }}</span>
    </RouterLink>
  </span>
  <span class="text-right tabular-nums text-text" :data-testid="`shelf-count-${set.id}`">{{ set.principles.length }}</span>
  <span class="usedby">
    <span
      v-for="mark in marks"
      :key="mark.projectId"
      class="inline-flex items-center gap-1.5 whitespace-nowrap"
      :title="`${mark.projectTitle}: ${mark.detail}`"
    >
      <span class="initial" aria-hidden="true">{{ mark.projectTitle.charAt(0).toUpperCase() }}</span>
      {{ mark.projectTitle }}
      <span class="sr-only">{{ mark.detail }}</span>
    </span>
  </span>
</template>

<style scoped>
.namecell {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  padding-block: 8px;
}

.name {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--color-text);
  font-size: var(--name-size, var(--text-title));
  font-weight: var(--name-weight, 600);
}

.name:hover {
  text-decoration: underline;
  text-underline-offset: 3px;
}

.coverage {
  display: grid;
  gap: 3px;
}

.square {
  display: grid;
  place-items: center;
  height: 24px;
  border: 1px solid transparent;
  border-radius: var(--radius-key);
  color: var(--color-text);
  font-size: var(--text-micro);
  font-variant-numeric: tabular-nums;
}

.square:hover {
  border-color: var(--color-text);
}

.n0 {
  border: 1px dashed var(--color-border-strong);
}

.n1 {
  background: var(--color-surface-hover);
}

.n2 {
  background: var(--color-border-strong);
}

.n3 {
  background: color-mix(in srgb, var(--color-border-field) 55%, var(--color-border-strong));
}

.usedby {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 10px;
  font-size: var(--text-small);
}

.initial {
  display: grid;
  place-items: center;
  width: 18px;
  height: 18px;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-key);
  background: var(--color-surface-hover);
  color: var(--color-text);
  font-size: var(--text-micro);
  font-weight: 600;
}

@container principles (width < 56rem) {
  .usedby {
    display: none;
  }
}

@container principles (width < 39rem) {
  .coverage {
    grid-column: 1 / -1;
    grid-row: 2;
  }
}
</style>
