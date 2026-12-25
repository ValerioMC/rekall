<script setup lang="ts">
import { computed } from 'vue'
import ShelfRow from './ShelfRow.vue'
import { generalOf, withoutGeneral } from '@/features/principles/lib/principle-library'
import type { PrincipleLanguage, PrincipleSet, PrincipleTopic } from '@/features/principles/model/principles'

const props = defineProps<{ languages: readonly PrincipleLanguage[]; topics: readonly PrincipleTopic[] }>()

const emit = defineEmits<{ newFramework: [language: PrincipleSet] }>()

defineSlots<{ default?(): unknown }>()

const general = computed(() => generalOf(props.languages))
const specific = computed(() => withoutGeneral(props.languages))
</script>

<template>
  <div>
    <div class="shelf overflow-hidden rounded-card border border-border bg-surface" data-testid="principle-shelf">
      <div class="shelf-row shelf-head text-caption font-medium text-text-subtle">
        <span>Place</span>
        <span class="grid gap-[3px]" :style="{ gridTemplateColumns: `repeat(${topics.length}, minmax(0, 1fr))` }">
          <span v-for="topic in topics" :key="topic.id" class="truncate text-center text-micro" :title="topic.name">
            {{ topic.name }}
          </span>
        </span>
        <span class="text-right">Principles</span>
        <span class="usedby-head">Used by</span>
      </div>

      <div v-if="general" class="shelf-row general" :data-testid="`shelf-general-${general.id}`">
        <ShelfRow :set="general" :topics="topics" />
      </div>
      <slot />

      <p v-if="general && specific.length > 0" class="band text-caption font-medium text-text-subtle">Languages and their frameworks</p>
      <details v-for="entry in specific" :key="entry.language.id" class="lang" open :data-testid="`shelf-language-${entry.language.id}`">
        <summary class="shelf-row language">
          <ShelfRow :set="entry.language" :topics="topics">
            <template #lead>
              <svg class="chevron size-4 shrink-0 text-text-subtle" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="m9 6 6 6-6 6" />
              </svg>
            </template>
          </ShelfRow>
        </summary>

        <div v-for="framework in entry.frameworks" :key="framework.id" class="shelf-row framework" :data-testid="`shelf-framework-${framework.id}`">
          <ShelfRow :set="framework" :topics="topics" />
        </div>

        <button
          type="button"
          class="addfw focus-ring-inset flex w-full items-center gap-2 border-t border-border bg-canvas py-2 pr-4 text-left text-small text-text-subtle hover:text-text"
          :data-testid="`shelf-new-framework-${entry.language.id}`"
          @click="emit('newFramework', entry.language)"
        >
          <svg class="size-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
          New framework in {{ entry.language.name }}
        </button>
      </details>
    </div>
    <p v-if="!$slots.default" class="mt-1.5 text-caption text-text-subtle">
      Each square is a topic in that place. A dashed square is one nobody has written in yet.
    </p>
  </div>
</template>

<style scoped>
.shelf-row {
  display: grid;
  grid-template-columns: minmax(190px, 1.2fr) minmax(320px, 1.6fr) 72px minmax(150px, 0.8fr);
  align-items: center;
  column-gap: 20px;
  padding-inline: 18px;
}

.shelf-head {
  align-items: end;
  min-height: 40px;
  padding-block: 8px 6px;
  border-bottom: 1px solid var(--color-border);
}

.general {
  --name-size: var(--text-heading);
  --name-weight: 500;
  min-height: 72px;
  border-bottom: 4px double var(--color-border-field);
  background: var(--color-surface-raised);
}

.general:last-child {
  border-bottom: 0;
}

.general:hover {
  background: var(--color-surface-hover);
}

.general :deep(.name) {
  letter-spacing: -0.015em;
}

.general :deep(.n0) {
  border-color: var(--color-border-field);
}

.general :deep(.n1) {
  background: var(--color-border-strong);
}

.general :deep(.n2) {
  background: var(--color-border-field);
}

.band {
  padding: 14px 18px 7px;
  border-bottom: 1px solid var(--color-border);
  background: var(--color-canvas);
}

.lang {
  border-bottom: 1px solid var(--color-border);
}

.lang:last-child {
  border-bottom: 0;
}

.language {
  min-height: 62px;
  list-style: none;
}

.language::-webkit-details-marker {
  display: none;
}

.language:hover {
  background: var(--color-surface-raised);
}

.chevron {
  transition: transform var(--motion-quick) var(--ease-move);
}

.lang[open] .chevron {
  transform: rotate(90deg);
}

.framework {
  --name-size: var(--text-body);
  --name-weight: 500;
  min-height: 50px;
  border-top: 1px solid var(--color-border);
  background: var(--color-canvas);
}

.framework:hover {
  background: var(--color-surface);
}

.framework :deep(.namecell) {
  position: relative;
  padding-left: 44px;
}

.framework :deep(.namecell)::before {
  content: '';
  position: absolute;
  left: 21px;
  top: -1px;
  bottom: 50%;
  width: 14px;
  border-bottom: 1px solid var(--color-border-field);
  border-left: 1px solid var(--color-border-field);
  border-bottom-left-radius: var(--radius-control);
}

.framework:not(:nth-last-of-type(1)) :deep(.namecell)::after {
  content: '';
  position: absolute;
  left: 21px;
  top: 50%;
  bottom: -2px;
  width: 1px;
  background: var(--color-border-field);
}

.addfw {
  padding-left: 62px;
}

:root:not([data-motion='reduced']) .lang[open] > .framework,
:root:not([data-motion='reduced']) .lang[open] > .addfw {
  animation: unfold var(--motion-move) var(--ease-enter) both;
}

@keyframes unfold {
  from {
    opacity: 0;
    transform: translateY(-6px);
  }
}

@container principles (width < 56rem) {
  .shelf-row {
    grid-template-columns: minmax(150px, 1fr) minmax(260px, 1.6fr) 48px;
  }

  .usedby-head {
    display: none;
  }
}

@container principles (width < 39rem) {
  .shelf-head {
    display: none;
  }

  .shelf-row {
    grid-template-columns: minmax(0, 1fr) auto;
    row-gap: 2px;
    padding: 0 12px 10px;
  }

  .band {
    padding-inline: 12px;
  }

  .framework :deep(.namecell) {
    padding-left: 30px;
  }

  .framework :deep(.namecell)::before {
    left: 8px;
  }

  .framework :deep(.namecell)::after {
    display: none;
  }
}
</style>
