<script setup lang="ts">
import { computed } from 'vue'
import { tokensOf } from '@/features/context/model/context'
import { formatCount } from '@/features/principles/lib/principle-copy'
import type { MapLayer } from '@/features/principles/lib/principle-map'

const props = defineProps<{ count: number; characters: number; layers: readonly MapLayer[] }>()

const shares = computed(() =>
  props.layers
    .map((layer) => ({
      id: layer.id,
      name: layer.kind === 'own' ? 'Own' : layer.name,
      characters: layer.principles.reduce((sum, principle) => sum + principle.bodyMarkdown.length, 0),
      own: layer.kind === 'own',
      written: layer.principles.length > 0
    }))
    .filter((share) => share.written)
)
</script>

<template>
  <section class="rounded-card border border-border bg-surface px-4.5 py-4" aria-label="What every session loads" data-testid="applies-totals">
    <p class="flex flex-wrap items-baseline gap-x-5.5 gap-y-1 text-small text-text-subtle" data-testid="project-principles-summary">
      <span><b class="figure">{{ formatCount(count) }}</b> {{ count === 1 ? 'principle' : 'principles' }}</span>
      <span><b class="figure">{{ formatCount(characters) }}</b> characters</span>
      <span><b class="figure">{{ formatCount(tokensOf(characters)) }}</b> tokens, about, loaded by every session</span>
    </p>
    <div class="mt-3 flex h-6.5 gap-0.5" aria-hidden="true">
      <span
        v-for="share in shares"
        :key="share.id"
        class="share"
        :class="share.own && 'own'"
        :style="{ flexGrow: Math.max(share.characters, 1) }"
        :title="share.name"
      >
        {{ share.name }}
      </span>
    </div>
  </section>
</template>

<style scoped>
.figure {
  margin-right: 4px;
  color: var(--color-text);
  font-size: var(--text-display);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.share {
  display: flex;
  flex-basis: 0;
  align-items: center;
  overflow: hidden;
  min-width: 56px;
  padding: 0 8px;
  border-radius: var(--radius-key);
  background: var(--color-surface-raised);
  box-shadow: inset 0 0 0 1px var(--color-border-strong);
  color: var(--color-text);
  font-size: var(--text-micro);
  white-space: nowrap;
  text-overflow: ellipsis;
  transform-origin: left;
}

.own {
  background: var(--color-surface-hover);
}

:root:not([data-motion='reduced']) .share {
  transition: flex-grow var(--motion-slow) var(--ease-move);
  animation: grow var(--motion-slow) var(--ease-enter) both;
}

@keyframes grow {
  from {
    transform: scaleX(0);
  }
}
</style>
