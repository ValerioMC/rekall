<script setup lang="ts">
import { computed } from 'vue'
import { differenceWords } from '@/features/principles/lib/principle-import-copy'
import {
  countStates,
  differencesIn,
  entriesOf,
  type ImportPlace
} from '@/features/principles/lib/principle-import'
import type { PrincipleImportEntry } from '@/features/principles/model/principles'
import type { PrincipleId } from '@/model/branded'

const props = defineProps<{
  places: readonly ImportPlace[]
  overwriteIds: readonly PrincipleId[]
  stage: 'preview' | 'nothing' | 'importing' | 'done'
}>()

const counts = computed(() => countStates(entriesOf(props.places)))
const differs = computed(() => differenceWords(differencesIn(props.places)))
const strata = computed(() => {
  let index = 0
  return props.places.map((place) => ({
    place,
    cells: place.principles.map((entry) => ({ entry, mark: markOf(entry), index: index++ }))
  }))
})

function markOf(entry: PrincipleImportEntry): string {
  if (entry.state === 'SAME') return 'same'
  if (entry.state === 'NEW') return entry.leftOut ? 'left-out' : 'new'
  return entry.held && props.overwriteIds.includes(entry.held.id) ? 'different taken' : 'different'
}
</script>

<template>
  <div :class="stage" data-testid="import-strata">
    <p v-if="stage === 'preview' || stage === 'importing'" class="legend" data-testid="import-legend">
      <span v-if="counts.added > 0"><i class="cell new" aria-hidden="true" /><b>{{ counts.added }}</b> new</span>
      <span v-if="counts.same > 0"><i class="cell same" aria-hidden="true" /><b>{{ counts.same }}</b> the same</span>
      <span v-if="counts.different > 0"><i class="cell different" aria-hidden="true" /><b>{{ counts.different }}</b> {{ differs }}</span>
    </p>
    <div class="strata" aria-hidden="true">
      <div v-for="{ place, cells } in strata" :key="place.key" class="place" :style="{ flexGrow: Math.max(place.principles.length, 1) }">
        <div class="cells">
          <i
            v-for="{ entry, mark, index } in cells"
            :key="entry.title"
            class="cell"
            :class="mark"
            :style="{ '--i': index }"
            :title="entry.title"
            :data-testid="`import-cell-${index}`"
          />
          <i v-if="place.beyondFile > 0 && stage !== 'nothing'" class="more" :title="`${place.beyondFile} more in this Rekall`">+{{ place.beyondFile }}</i>
        </div>
        <span class="name">{{ place.name }} <small>{{ place.principles.length }}</small></span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.legend {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 20px;
  margin-bottom: 9px;
  font-size: var(--text-small);
}

.legend span {
  display: inline-flex;
  align-items: center;
  gap: 7px;
}

.legend b {
  color: var(--color-text);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.legend .cell {
  flex: none;
  width: 11px;
  height: 14px;
}

.strata {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.place {
  flex-basis: 0;
  min-width: min-content;
}

.name {
  display: block;
  margin-top: 5px;
  color: var(--color-text-muted);
  font-size: var(--text-caption);
  white-space: nowrap;
}

.name small {
  color: var(--color-text-subtle);
  font-size: inherit;
  font-variant-numeric: tabular-nums;
}

.cells {
  display: flex;
  flex-wrap: wrap;
  gap: 2px;
}

.cell {
  position: relative;
  flex: 1 1 0;
  overflow: hidden;
  min-width: 2px;
  height: 22px;
  border: 1px solid var(--color-border-field);
  border-radius: 2px;
}

.cell::before,
.cell::after {
  content: '';
  position: absolute;
  inset: -1px;
}

.cell::before {
  background: var(--color-text-muted);
  transform: scaleY(0);
  transform-origin: bottom;
}

.cell::after {
  background: var(--color-text-muted);
  opacity: 0;
}

.same,
.nothing .cell {
  background: var(--color-border-field);
}

.different::after {
  right: 50%;
  background: var(--color-border-field);
  opacity: 1;
  transition:
    transform var(--motion-move) var(--ease-move),
    background-color var(--motion-move) var(--ease-move);
}

.taken::after {
  background: var(--color-text-muted);
  transform: translateX(100%);
}

.more {
  flex: 1.6 1 0;
  align-self: center;
  padding-left: 3px;
  color: var(--color-text-subtle);
  font-size: var(--text-micro);
  font-style: normal;
  white-space: nowrap;
}

.strata .cell {
  animation: fade-in var(--motion-quick) var(--ease-move) calc(min(var(--i), 80) * 7ms) both;
}

.importing .strata :is(.new, .left-out)::after {
  animation: wave var(--motion-loop) var(--ease-move) calc(min(var(--i), 80) * 22ms) infinite;
}

.done .new::before {
  animation: fill var(--motion-slow) var(--ease-enter) calc(min(var(--i), 80) * 11ms) both;
}

.done .left-out::before {
  transform: scaleY(0.28);
  animation: fade-in var(--motion-slow) var(--ease-enter) 200ms both;
}

@keyframes wave {
  0%,
  45%,
  100% {
    opacity: 0;
  }

  18% {
    opacity: 0.38;
  }
}

@keyframes fill {
  from {
    transform: scaleY(0);
  }

  to {
    transform: none;
  }
}

@container transfer (width < 37.5rem) {
  .strata {
    gap: 10px 0;
  }

  .place {
    display: grid;
    flex: 1 0 100%;
    grid-template-columns: 96px minmax(0, 1fr);
    align-items: center;
  }

  .name {
    order: -1;
    margin: 0;
    white-space: normal;
    overflow-wrap: anywhere;
  }

  .strata .cell {
    flex: 0 0 13px;
    height: 18px;
  }

  .more {
    flex: none;
  }
}
</style>
