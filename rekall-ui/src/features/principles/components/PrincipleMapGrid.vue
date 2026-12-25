<script setup lang="ts">
import { computed, ref } from 'vue'
import MoveMenu, { type MoveTarget } from './MoveMenu.vue'
import type { PlaceGroup } from '@/features/principles/lib/places'
import { excerptOf } from '@/features/principles/lib/principle-copy'
import { winningLayers, type MapLayer, type MapRow } from '@/features/principles/lib/principle-map'
import type { PrincipleId, PrincipleSetId, PrincipleTopicId } from '@/model/branded'

export interface DiscussedSpot {
  readonly layerId: string
  readonly topicId: PrincipleTopicId
  readonly phase: 'starting' | 'talking'
}

const props = withDefaults(
  defineProps<{
    layers: readonly MapLayer[]
    rows: readonly MapRow[]
    focusedId?: string | null
    places?: readonly PlaceGroup[] | null
    ranked?: boolean
    discussable?: boolean
    discussed?: DiscussedSpot | null
    arrivedId?: PrincipleId | null
  }>(),
  { focusedId: null, places: null, ranked: false, discussable: false, discussed: null, arrivedId: null }
)

const emit = defineEmits<{
  open: [layerId: string, principleId: PrincipleId]
  add: [layerId: string, topicId: PrincipleTopicId]
  discuss: [layerId: string, topicId: PrincipleTopicId]
  move: [layerId: string, principleId: PrincipleId, target: MoveTarget]
}>()

interface Spot {
  readonly layerId: string
  readonly topicId: PrincipleTopicId
}

const solo = computed(() => props.layers.length === 1 && props.layers[0]?.kind === 'general')
const topics = computed(() => props.rows.map((row) => row.topic))
const winners = computed(() => (props.ranked ? props.rows.map((row) => winningLayers(row.cells)) : []))
const dragging = ref<(Spot & { readonly principleId: PrincipleId }) | null>(null)
const over = ref<Spot | null>(null)

function isTarget(layerId: string, topicId: PrincipleTopicId): boolean {
  return over.value?.layerId === layerId && over.value.topicId === topicId
}

function phaseOf(layerId: string, topicId: PrincipleTopicId): DiscussedSpot['phase'] | null {
  const spot = props.discussed
  return spot?.layerId === layerId && spot.topicId === topicId ? spot.phase : null
}

function isElsewhere(layerId: string, topicId: PrincipleTopicId): boolean {
  const from = dragging.value
  return from !== null && (from.layerId !== layerId || from.topicId !== topicId)
}

function lift(event: DragEvent, layerId: string, topicId: PrincipleTopicId, principleId: PrincipleId): void {
  event.dataTransfer?.setData('text/plain', principleId)
  dragging.value = { layerId, topicId, principleId }
}

function hover(event: DragEvent, layerId: string, topicId: PrincipleTopicId): void {
  if (!isElsewhere(layerId, topicId)) return
  event.preventDefault()
  over.value = { layerId, topicId }
}

function settle(): void {
  dragging.value = null
  over.value = null
}

function drop(layerId: string, topicId: PrincipleTopicId): void {
  const from = dragging.value
  if (from && isElsewhere(layerId, topicId)) {
    emit('move', from.layerId, from.principleId, {
      ...(layerId !== from.layerId ? { setId: layerId as PrincipleSetId } : {}),
      ...(topicId !== from.topicId ? { topicId } : {})
    })
  }
  settle()
}

function trackOf(layer: MapLayer): string {
  if (solo.value) return 'minmax(0, 1fr)'
  if (!props.focusedId) return 'minmax(196px, 1fr)'
  return layer.id === props.focusedId ? 'minmax(360px, 2.2fr)' : 'minmax(150px, 0.7fr)'
}

const tracks = computed(() => ({
  gridTemplateColumns: `172px ${props.layers.map(trackOf).join(' ')}`,
  gridTemplateRows: `auto repeat(${props.rows.length}, auto)`
}))
</script>

<template>
  <div class="mapwrap overflow-x-auto rounded-card border border-border bg-surface" data-testid="principle-map">
    <div class="map" :class="solo && 'solo'" :style="tracks">
      <div class="col topics">
        <div class="colhead">
          <span class="group" />
          <span class="name">Topic</span>
        </div>
        <div v-for="(row, t) in rows" :key="row.topic.id" class="topic" :style="{ '--t': t + 1 }">
          <strong class="block font-semibold text-text">{{ row.topic.name }}</strong>
          <span v-if="row.topic.hint" class="mt-0.5 block text-caption leading-snug text-text-subtle">{{ row.topic.hint }}</span>
        </div>
      </div>

      <div
        v-for="(layer, c) in layers"
        :key="layer.id"
        class="col"
        :class="{
          general: layer.kind === 'general',
          framework: layer.kind === 'framework',
          closes: layer.kind === 'framework' && layer.closesGroup,
          own: layer.kind === 'own',
          focus: layer.id === focusedId,
          dim: focusedId !== null && layer.id !== focusedId
        }"
        :data-testid="`map-column-${layer.id}`"
      >
        <div class="colhead">
          <span class="group">{{ layer.group }}</span>
          <span class="name">
            {{ layer.name }}
            <small class="text-caption font-normal tabular-nums text-text-subtle">{{ layer.principles.length }}</small>
          </span>
        </div>

        <div
          v-for="(row, t) in rows"
          :key="row.topic.id"
          class="cell"
          :class="{ target: isTarget(layer.id, row.topic.id) }"
          :style="{ '--t': t + 1, '--c': c + 1 }"
          :data-layer="layer.name"
          :data-testid="`map-cell-${layer.id}-${row.topic.id}`"
          @dragover="hover($event, layer.id, row.topic.id)"
          @dragleave="isTarget(layer.id, row.topic.id) && (over = null)"
          @drop.prevent="drop(layer.id, row.topic.id)"
        >
          <p v-if="isTarget(layer.id, row.topic.id)" class="landing">Move to {{ layer.name }}, under {{ row.topic.name }}</p>
          <div
            v-for="principle in row.cells[c]?.principles ?? []"
            :key="principle.id"
            class="chip"
            :class="{ movable: places, lifted: dragging?.principleId === principle.id }"
          >
            <button
              type="button"
              class="principle focus-ring"
              :class="principle.id === arrivedId && 'arrived'"
              :title="principle.title"
              :draggable="places ? 'true' : 'false'"
              :data-testid="`map-principle-${principle.id}`"
              @click="emit('open', layer.id, principle.id)"
              @dragstart="lift($event, layer.id, row.topic.id, principle.id)"
              @dragend="settle"
            >
              <span class="title">{{ principle.title }}</span>
              <span v-if="solo || layer.id === focusedId" class="excerpt">{{ excerptOf(principle.bodyMarkdown) }}</span>
            </button>
            <MoveMenu
              v-if="places"
              :places="places"
              :topics="topics"
              :set-id="layer.id"
              :topic-id="row.topic.id"
              :label="`Move ${principle.title}`"
              trigger-class="more"
              @move="emit('move', layer.id, principle.id, $event)"
            >
              <svg class="size-3.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <circle cx="5" cy="12" r="1.6" />
                <circle cx="12" cy="12" r="1.6" />
                <circle cx="19" cy="12" r="1.6" />
              </svg>
            </MoveMenu>
          </div>
          <span v-if="winners[t]?.includes(layer.id)" class="wins">wins on this topic</span>
          <template v-if="layer.silent">
            <span v-if="(row.cells[c]?.principles.length ?? 0) === 0" class="nothing">Says nothing</span>
          </template>
          <p v-else-if="phaseOf(layer.id, row.topic.id) === 'starting'" class="spot" :data-testid="`map-spot-${layer.id}-${row.topic.id}`">
            <svg class="size-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="m5 12.5 4.5 4.5L19 7.5" />
            </svg>
            Starts here
          </p>
          <p v-else-if="phaseOf(layer.id, row.topic.id) === 'talking'" class="spot talking" :data-testid="`map-spot-${layer.id}-${row.topic.id}`">
            <span class="session-orb size-2 shrink-0 rounded-full bg-session" aria-hidden="true" />
            Being discussed
          </p>
          <div v-else-if="discussable && (row.cells[c]?.principles.length ?? 0) > 0" class="addin pair">
            <button
              type="button"
              class="focus-ring rounded-key"
              :aria-label="`Discuss a principle on ${row.topic.name} for ${layer.name}`"
              :data-testid="`map-discuss-${layer.id}-${row.topic.id}`"
              @click="emit('discuss', layer.id, row.topic.id)"
            >
              + Discuss
            </button>
            <button
              type="button"
              class="focus-ring rounded-key"
              :aria-label="`Write a principle on ${row.topic.name} in ${layer.name}`"
              :data-testid="`map-add-${layer.id}-${row.topic.id}`"
              @click="emit('add', layer.id, row.topic.id)"
            >
              + Write
            </button>
          </div>
          <div v-else-if="discussable" class="slot choice">
            <span class="rest" aria-hidden="true">Empty</span>
            <span class="offer">
              <button
                type="button"
                class="focus-ring-inset"
                :aria-label="`Discuss a principle on ${row.topic.name} for ${layer.name}`"
                :data-testid="`map-discuss-${layer.id}-${row.topic.id}`"
                @click="emit('discuss', layer.id, row.topic.id)"
              >
                Discuss
              </button>
              <button
                type="button"
                class="focus-ring-inset"
                title="Write it by hand"
                :aria-label="`Write a principle on ${row.topic.name} in ${layer.name}`"
                :data-testid="`map-add-${layer.id}-${row.topic.id}`"
                @click="emit('add', layer.id, row.topic.id)"
              >
                Write
              </button>
            </span>
          </div>
          <button
            v-else-if="(row.cells[c]?.principles.length ?? 0) > 0"
            type="button"
            class="addin focus-ring"
            :aria-label="`Add a principle on ${row.topic.name} to ${layer.name}`"
            :data-testid="`map-add-${layer.id}-${row.topic.id}`"
            @click="emit('add', layer.id, row.topic.id)"
          >
            + Add here
          </button>
          <button
            v-else
            type="button"
            class="slot focus-ring"
            :aria-label="`Write a principle on ${row.topic.name} in ${layer.name}`"
            :data-testid="`map-add-${layer.id}-${row.topic.id}`"
            @click="emit('add', layer.id, row.topic.id)"
          >
            <span class="rest">Empty</span>
            <span class="offer">+ Write here</span>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.map {
  display: grid;
  grid-auto-flow: column;
  min-width: min-content;
}

.col {
  display: grid;
  grid-row: 1 / -1;
  grid-template-rows: subgrid;
  min-width: 0;
  border-left: 1px solid var(--color-border);
}

.col.topics {
  position: sticky;
  left: 0;
  z-index: 2;
  border-left: 0;
  background: var(--color-surface);
  box-shadow: 1px 0 0 var(--color-border);
}

.col.own {
  background: var(--color-canvas);
}

.col.general,
.col.focus {
  background: var(--color-surface-raised);
}

.colhead {
  padding: 10px 12px;
  border-bottom: 1px solid var(--color-border-strong);
}

.group {
  display: block;
  min-height: 16px;
  margin-bottom: 4px;
  white-space: nowrap;
  color: var(--color-text-subtle);
  font-size: var(--text-micro);
  font-weight: 600;
}

.name {
  display: flex;
  align-items: baseline;
  gap: 8px;
  color: var(--color-text);
  font-size: var(--text-title);
  font-weight: 600;
}

.framework .group {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-right: -12px;
}

.framework .group::after {
  content: '';
  flex: 1;
  border-top: 1px solid var(--color-border-strong);
}

.framework .group:empty {
  margin-left: -13px;
}

.framework.closes .group {
  margin-right: 0;
}

.framework.closes .group::after {
  position: relative;
  top: 3px;
  height: 6px;
  border-right: 1px solid var(--color-border-strong);
}

.topic {
  padding: 12px;
  border-top: 1px solid var(--color-border);
}

.cell {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  min-height: 62px;
  padding: 8px;
  border-top: 1px solid var(--color-border);
}

.chip {
  position: relative;
}

.chip :deep(.more) {
  position: absolute;
  top: 4px;
  right: 4px;
  display: grid;
  place-items: center;
  width: 20px;
  height: 20px;
  border-radius: var(--radius-key);
  color: var(--color-text-muted);
  opacity: 0;
}

.chip:hover :deep(.more),
.chip:focus-within :deep(.more),
.chip :deep(.more[aria-expanded='true']) {
  opacity: 1;
}

.chip :deep(.more:hover) {
  background: var(--color-canvas);
  color: var(--color-text);
}

.movable .principle {
  padding-right: 28px;
}

.lifted .principle {
  border-style: dashed;
  border-color: var(--color-border-field);
  background: transparent;
  color: var(--color-text-subtle);
}

.cell.target {
  background: var(--color-accent-soft);
}

.landing {
  padding: 6px 8px;
  border: 1px dashed var(--color-accent);
  border-radius: var(--radius-control);
  color: var(--color-text);
  font-size: var(--text-caption);
  text-align: center;
}

.principle {
  display: block;
  width: 100%;
  padding: 6px 8px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-control);
  background: var(--color-surface-raised);
  color: var(--color-text);
  font-size: var(--text-small);
  line-height: 1.35;
  text-align: left;
  transition:
    border-color var(--motion-quick) var(--ease-move),
    background-color var(--motion-quick) var(--ease-move);
}

.principle:hover {
  border-color: var(--color-border-field);
  background: var(--color-surface-hover);
}

.title {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
}

.solo .principle {
  display: grid;
  grid-template-columns: minmax(240px, 0.42fr) minmax(0, 1fr);
  align-items: baseline;
  gap: 16px;
  padding: 8px 28px 8px 12px;
}

.general .principle,
.focus .principle {
  border-color: var(--color-border-strong);
  background: var(--color-surface);
}

.dim .title {
  -webkit-line-clamp: 1;
  color: var(--color-text-muted);
}

.excerpt {
  display: block;
  overflow: hidden;
  margin-top: 2px;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--color-text-subtle);
  font-size: var(--text-caption);
}

.solo .title {
  font-weight: 500;
}

.solo .excerpt {
  margin: 0;
}

.wins {
  align-self: flex-end;
  padding: 0 7px;
  border: 1px solid var(--color-border-strong);
  border-radius: 9999px;
  color: var(--color-text);
  font-size: var(--text-micro);
}

.nothing {
  color: var(--color-text-subtle);
  font-size: var(--text-caption);
}

.addin {
  flex: none;
  height: 20px;
  margin-top: auto;
  margin-bottom: -4px;
  padding-inline: 8px;
  color: var(--color-text-muted);
  font-size: var(--text-caption);
  text-align: left;
  opacity: 0;
  transition: opacity var(--motion-quick) var(--ease-move);
}

.addin.pair {
  display: flex;
  align-items: center;
  gap: 12px;
}

.addin.pair button {
  cursor: pointer;
}

.addin.pair button:hover {
  color: var(--color-text);
  text-decoration: underline;
  text-underline-offset: 2px;
}

.cell:hover .addin,
.addin:focus-within,
.addin:focus-visible {
  opacity: 1;
}

@media (hover: none) {
  .addin {
    opacity: 1;
  }
}

.slot {
  display: grid;
  flex: 1;
  place-items: center;
  min-height: 36px;
  border: 1px dashed var(--color-border-strong);
  border-radius: var(--radius-control);
  color: var(--color-text-subtle);
  font-size: var(--text-caption);
  transition:
    border-color var(--motion-quick) var(--ease-move),
    color var(--motion-quick) var(--ease-move);
}

.slot .rest,
.slot .offer {
  grid-area: 1 / 1;
}

.slot .offer {
  opacity: 0;
}

.slot.choice {
  place-items: stretch;
}

.slot.choice .rest {
  place-self: center;
}

.slot.choice .offer {
  display: grid;
  grid-template-columns: 1.25fr 1fr;
}

.slot.choice button {
  cursor: pointer;
  color: var(--color-text-muted);
}

.slot.choice button:first-child {
  color: var(--color-text);
  font-weight: 500;
}

.slot.choice button + button {
  border-left: 1px solid var(--color-border-strong);
}

.slot.choice button:hover,
.slot.choice button:focus-visible {
  background: var(--color-accent-soft);
  color: var(--color-text);
}

.spot {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  gap: 7px;
  min-height: 36px;
  border: 1px solid var(--color-text);
  border-radius: var(--radius-control);
  background: var(--color-surface-hover);
  color: var(--color-text);
  font-size: var(--text-caption);
  font-weight: 600;
}

.spot.talking {
  border-color: var(--color-session-line);
  background: var(--color-session-soft);
  color: var(--color-session-strong);
  font-weight: 500;
}

.solo .spot {
  width: 100%;
  max-width: 320px;
}

.principle.arrived {
  border-color: color-mix(in srgb, var(--color-safe) 45%, transparent);
}

:root:not([data-motion='reduced']) .principle.arrived {
  animation: land var(--motion-slow) var(--ease-enter) both;
}

@keyframes land {
  from {
    opacity: 0;
    transform: translateY(-8px);
  }
}

.solo .slot {
  width: 100%;
  max-width: 320px;
}

.slot:hover,
.slot:focus-visible {
  border-style: solid;
  border-color: var(--color-accent);
  background: var(--color-accent-soft);
  color: var(--color-text);
}

.slot.choice:hover,
.slot.choice:focus-within {
  border-style: solid;
  border-color: var(--color-accent);
  background: transparent;
}

.slot:hover .rest,
.slot:focus-within .rest,
.slot:focus-visible .rest {
  opacity: 0;
}

.slot:hover .offer,
.slot:focus-within .offer,
.slot:focus-visible .offer {
  opacity: 1;
}

@media (hover: none) {
  .slot.choice .rest {
    opacity: 0;
  }

  .slot.choice .offer {
    opacity: 1;
  }
}

@container principles (width < 50rem) {
  .solo .principle {
    grid-template-columns: minmax(0, 1fr);
    gap: 0;
  }
}

@container principles (width < 39rem) {
  .mapwrap {
    overflow: visible;
  }

  .map {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .col {
    display: contents;
  }

  .colhead {
    display: none;
  }

  .topic {
    order: calc(var(--t) * 100);
    padding-block: 8px;
    background: var(--color-surface-raised);
  }

  .cell {
    order: calc(var(--t) * 100 + var(--c));
    min-height: 0;
    padding: 4px 10px 6px;
    border-top: 0;
  }

  .cell::before {
    content: attr(data-layer);
    padding-top: 4px;
    color: var(--color-text-subtle);
    font-size: var(--text-micro);
    font-weight: 600;
  }

  .slot,
  .spot {
    min-height: 28px;
  }

  .solo .slot,
  .solo .spot {
    max-width: none;
  }
}
</style>
