<script setup lang="ts">
import { computed, useId } from 'vue'
import type { SourceState } from './BuiltWithRail.vue'
import type { SourceUse } from '@/features/principles/lib/project-choice'
import type { PrincipleSet } from '@/features/principles/model/principles'

const USES: readonly { readonly value: SourceUse; readonly label: string }[] = [
  { value: 'none', label: 'Not used' },
  { value: 'chosen', label: 'Chosen' },
  { value: 'whole', label: 'Whole' }
]

const props = withDefaults(
  defineProps<{ set: PrincipleSet; state: SourceState; busy: boolean; nested?: boolean; last?: boolean }>(),
  { nested: false, last: false }
)

const emit = defineEmits<{ use: [use: SourceUse]; open: [] }>()

const name = useId()
const total = computed(() => props.set.principles.length)

const words = computed(() => {
  const { use, ticked, leftOut } = props.state
  if (use === 'none') return { text: 'Not used. Sessions receive nothing from it.', link: null }
  if (use === 'chosen') {
    if (ticked === 0) return { text: 'Chosen: tick the ones you want.', link: null }
    return { text: `Chosen: ${ticked} of ${total.value}. Later additions are not taken.`, link: 'Change' }
  }
  if (leftOut === 0) return { text: `Whole: all ${total.value}, and any added later.`, link: total.value > 0 ? 'Leave some out' : null }
  return {
    text: `Whole, ${leftOut} left out: ${total.value - leftOut} of ${total.value}, and any added later.`,
    link: 'See it'
  }
})
</script>

<template>
  <div class="source" :class="[set.general && 'general', nested && 'nested', last && 'last', state.use === 'none' && 'unused']" :data-testid="`source-${set.id}`">
    <div class="flex items-baseline justify-between gap-2">
      <strong class="min-w-0 truncate" :class="[set.general && 'text-title', state.use === 'none' ? 'font-medium text-text-muted' : 'font-semibold text-text']">{{ set.name }}</strong>
      <small class="whitespace-nowrap text-caption tabular-nums text-text-subtle">{{ total }} {{ total === 1 ? 'principle' : 'principles' }}</small>
    </div>
    <p v-if="set.general" class="mt-0.5 text-caption text-text-subtle">Holds whatever the project is built with.</p>
    <div class="use" role="radiogroup" :aria-label="`How this project uses ${set.name}`">
      <label v-for="option in USES" :key="option.value">
        <input
          type="radio"
          class="sr-only"
          :name="name"
          :checked="state.use === option.value"
          :disabled="busy"
          :data-testid="`use-${set.id}-${option.value}`"
          @change="emit('use', option.value)"
        />
        {{ option.label }}
      </label>
    </div>
    <p class="mt-1.5 text-caption text-text-muted" :data-testid="`words-${set.id}`">
      {{ words.text }}
      <button v-if="words.link" type="button" class="focus-ring cursor-pointer rounded-key text-text underline underline-offset-2" :data-testid="`open-${set.id}`" @click="emit('open')">
        {{ words.link }}
      </button>
    </p>
  </div>
</template>

<style scoped>
.source {
  position: relative;
  padding: 10px 14px 12px;
  border-top: 1px solid var(--color-border);
}

.general {
  border-top: 0;
  padding-block: 14px 15px;
  background: var(--color-surface-raised);
}

.nested {
  padding-left: 40px;
}

.nested::before {
  content: '';
  position: absolute;
  left: 18px;
  top: 0;
  width: 12px;
  height: 20px;
  border-bottom: 1px solid var(--color-border-field);
  border-left: 1px solid var(--color-border-field);
  border-bottom-left-radius: var(--radius-control);
}

.nested:not(.last)::after {
  content: '';
  position: absolute;
  left: 18px;
  top: 20px;
  bottom: -1px;
  width: 1px;
  background: var(--color-border-field);
}

.use {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 2px;
  margin-top: 7px;
  padding: 2px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-control);
  background: var(--color-canvas);
}

.use label {
  padding: 3px 0;
  border-radius: var(--radius-key);
  color: var(--color-text-subtle);
  font-size: var(--text-caption);
  text-align: center;
  cursor: pointer;
}

.use label:hover {
  color: var(--color-text);
}

.use label:has(input:checked) {
  background: var(--color-surface-hover);
  box-shadow: inset 0 0 0 1px var(--color-border-field);
  color: var(--color-text);
  font-weight: 600;
}

.use label:has(input:disabled) {
  cursor: progress;
}

.use label:has(input:focus-visible) {
  outline: 2px solid var(--color-accent);
}
</style>
