<script setup lang="ts">
import { computed, useId } from 'vue'
import ComparedText from './ComparedText.vue'
import type { ImportDifference } from '@/features/principles/lib/principle-import'
import { compareTexts } from '@/features/principles/lib/text-comparison'

const props = defineProps<{ difference: ImportDifference; taken: boolean }>()

const emit = defineEmits<{ take: [taken: boolean] }>()

const group = useId()
const what = computed(() => (props.difference.textDiffers ? 'text' : 'topic'))
const where = computed(() =>
  props.difference.topicDiffers ? props.difference.place : `${props.difference.place}, ${props.difference.file.topic}`
)
const texts = computed(() => compareTexts(props.difference.here.bodyMarkdown, props.difference.file.bodyMarkdown))
</script>

<template>
  <article class="difference" :data-testid="`import-difference-${difference.id}`">
    <header class="mb-1.5 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
      <h4 :id="group" class="font-semibold text-text">{{ difference.title }}</h4>
      <span class="text-caption text-text-subtle">{{ where }}</span>
    </header>
    <div class="sides" :class="taken && 'taken'" role="radiogroup" :aria-labelledby="group">
      <span class="thumb" aria-hidden="true" />
      <label class="side">
        <input
          type="radio"
          class="sr-only"
          :name="`${group}-side`"
          :checked="!taken"
          :data-testid="`import-keep-${difference.id}`"
          @change="emit('take', false)"
        />
        <span class="top">
          <span class="dot" aria-hidden="true" />
          <strong>Keep the {{ what }} here</strong>
          <em v-if="difference.topicDiffers">{{ difference.here.topic }}</em>
        </span>
        <ComparedText v-if="difference.textDiffers" :runs="texts.here" />
        <span v-else class="flex-1 text-small">The text is the same.</span>
        <span class="impact">Nothing changes for any project.</span>
      </label>
      <label class="side">
        <input
          type="radio"
          class="sr-only"
          :name="`${group}-side`"
          :checked="taken"
          :data-testid="`import-take-${difference.id}`"
          @change="emit('take', true)"
        />
        <span class="top">
          <span class="dot" aria-hidden="true" />
          <strong>Take the file’s {{ what }}</strong>
          <em v-if="difference.topicDiffers" class="moved">{{ difference.file.topic }}</em>
        </span>
        <ComparedText v-if="difference.textDiffers" :runs="texts.file" />
        <span v-else class="flex-1 text-small">The text is the same.</span>
        <span class="impact" :data-testid="`import-impact-${difference.id}`">
          <template v-if="difference.otherProjects.length === 0">No other project uses it.</template>
          <template v-else>
            <span>Also changes it for</span>
            <span v-for="title in difference.otherProjects" :key="title" class="inline-flex items-center gap-1.5">
              <span class="initial" aria-hidden="true">{{ title.charAt(0).toUpperCase() }}</span>{{ title }}
            </span>
          </template>
        </span>
      </label>
    </div>
  </article>
</template>

<style scoped>
.sides {
  position: relative;
  display: grid;
  grid-template-columns: 1fr 1fr;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-control);
  background: var(--color-canvas);
}

.thumb {
  position: absolute;
  inset: -1px auto -1px -1px;
  width: calc(50% + 1px);
  border: 1px solid var(--color-text-subtle);
  border-radius: var(--radius-control);
  background: var(--color-surface-raised);
  transition: transform var(--motion-move) var(--ease-move);
}

.taken .thumb {
  transform: translateX(100%);
}

.side {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 7px;
  min-width: 0;
  padding: 11px 14px 12px;
  cursor: pointer;
}

.side:has(:focus-visible) {
  border-radius: var(--radius-control);
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}

.top {
  display: flex;
  align-items: center;
  gap: 8px;
}

.top strong {
  color: var(--color-text-muted);
  font-weight: 500;
  transition: color var(--motion-quick) var(--ease-move);
}

.side:has(:checked) strong {
  color: var(--color-text);
}

.top em {
  margin-left: auto;
  color: var(--color-text-subtle);
  font-size: var(--text-caption);
  font-style: normal;
}

.top .moved {
  padding: 0 5px;
  border-radius: var(--radius-key);
  background: color-mix(in srgb, var(--color-border-strong) 60%, transparent);
  color: var(--color-text);
}

.dot {
  display: grid;
  flex: none;
  place-items: center;
  width: 14px;
  height: 14px;
  border: 1px solid var(--color-border-field);
  border-radius: 50%;
}

.dot::after {
  content: '';
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--color-text);
  transform: scale(0);
  transition: transform var(--motion-quick) var(--ease-enter);
}

.side:has(:checked) .dot {
  border-color: var(--color-text);
}

.side:has(:checked) .dot::after {
  transform: none;
}

.impact {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 6px;
  min-height: 20px;
  color: var(--color-text-subtle);
  font-size: var(--text-caption);
}

.taken .side:has(:checked) .impact {
  color: var(--color-text);
}

.initial {
  display: grid;
  place-items: center;
  width: 16px;
  height: 16px;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-key);
  background: var(--color-surface-hover);
  color: var(--color-text);
  font-size: var(--text-micro);
  font-weight: 600;
}

@container transfer (width < 37.5rem) {
  .sides {
    grid-template-columns: 1fr;
    grid-auto-rows: 1fr;
  }

  .thumb {
    inset: -1px -1px auto;
    width: auto;
    height: calc(50% + 1px);
  }

  .taken .thumb {
    transform: translateY(100%);
  }
}
</style>
