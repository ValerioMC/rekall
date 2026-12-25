<script setup lang="ts">
import type { MapPrinciple } from '@/features/principles/lib/principle-map'
import type { PlaceKind } from '@/features/principles/model/principles'
import type { PrincipleId } from '@/model/branded'

export interface TopicLayer {
  readonly id: string
  readonly name: string
  readonly kind: PlaceKind
  readonly principles: readonly MapPrinciple[]
}

const KIND_LABEL: Readonly<Record<PlaceKind, string>> = {
  general: 'any language',
  language: 'language',
  framework: 'framework',
  own: 'project, the last word'
}

defineProps<{ topic: string; layers: readonly TopicLayer[]; currentId: PrincipleId }>()

const emit = defineEmits<{ write: [layerId: string] }>()

function holds(layer: TopicLayer, id: PrincipleId): boolean {
  return layer.principles.some((principle) => principle.id === id)
}
</script>

<template>
  <section class="rounded-card border border-border bg-surface" data-testid="topic-layers">
    <div class="px-4 pb-2 pt-3">
      <h3 class="text-title font-semibold text-text">{{ topic }}, layer by layer</h3>
      <p class="mt-0.5 text-caption text-text-subtle">{{
          layers.length > 1
            ? 'Each layer below is more specific and wins over the ones above it.'
            : 'Every language and framework adds to it, and wins where it says something else.'
        }}</p>
    </div>
    <ol class="px-3 pb-3.5 pt-1">
      <li
        v-for="layer in layers"
        :key="layer.id"
        class="layer"
        :class="[layer.kind, holds(layer, currentId) && 'here']"
        :data-testid="`topic-layer-${layer.id}`"
      >
        <h4 class="flex justify-between gap-2 px-2.5 py-2 text-small font-semibold text-text">
          {{ layer.name }}
          <span class="font-normal text-text-subtle">{{ KIND_LABEL[layer.kind] }}</span>
        </h4>
        <template v-for="principle in layer.principles" :key="principle.id">
          <p v-if="principle.id === currentId" class="border-t border-border px-2.5 py-1.5 text-small font-medium text-text">
            {{ principle.title }} (reading)
          </p>
          <details v-else class="border-t border-border" :data-testid="`layer-principle-${principle.id}`">
            <summary class="focus-ring-inset flex items-center gap-2 px-2.5 py-1.5 text-small text-text">
              <svg class="chevron size-3.5 shrink-0 text-text-subtle" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="m9 6 6 6-6 6" />
              </svg>
              {{ principle.title }}
            </summary>
            <p class="max-h-60 overflow-y-auto whitespace-pre-line pb-2.5 pl-8 pr-2.5 text-small">{{ principle.bodyMarkdown }}</p>
          </details>
        </template>
        <div v-if="layer.principles.length === 0" class="flex justify-between gap-2 border-t border-dashed border-border-strong px-2.5 py-1.5 text-caption text-text-subtle">
          <span>Says nothing on {{ topic }}</span>
          <button type="button" class="focus-ring cursor-pointer rounded-key hover:text-text" :data-testid="`layer-write-${layer.id}`" @click="emit('write', layer.id)">
            Write here
          </button>
        </div>
      </li>
    </ol>
  </section>
</template>

<style scoped>
.layer {
  position: relative;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-control);
  background: var(--color-canvas);
  list-style: none;
}

.layer + .layer {
  margin-top: 14px;
}

.layer + .layer::before {
  content: '';
  position: absolute;
  left: 16px;
  top: -15px;
  width: 1px;
  height: 14px;
  background: var(--color-border-field);
}

.layer + .layer::after {
  content: '';
  position: absolute;
  left: 13px;
  top: -7px;
  width: 5px;
  height: 5px;
  border-right: 1px solid var(--color-border-field);
  border-bottom: 1px solid var(--color-border-field);
  transform: rotate(45deg);
}

.language {
  margin-left: 14px;
}

.framework {
  margin-left: 28px;
}

.own {
  margin-left: 42px;
}

.here {
  border-color: var(--color-border-field);
  background: var(--color-surface-raised);
}

summary {
  list-style: none;
}

summary::-webkit-details-marker {
  display: none;
}

.chevron {
  transition: transform var(--motion-quick) var(--ease-move);
}

details[open] .chevron {
  transform: rotate(90deg);
}

:root:not([data-motion='reduced']) details[open] p {
  animation: unfold var(--motion-quick) var(--ease-enter) both;
}

@keyframes unfold {
  from {
    opacity: 0;
    transform: translateY(-4px);
  }
}
</style>
