<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import type { Place } from '@/common/shell/history-place'
import type { HistoryDirection } from '@/common/shell/history-shortcut'
import {
  distanceLabel,
  isPickable,
  spokenRow,
  trailViewOf,
  type TrailRow,
  type TrailSides
} from '@/common/shell/history-trail-view'
import HistoryPlaceGlyph from '@/components/shell/HistoryPlaceGlyph.vue'
import HistoryPlaceTitle from '@/components/shell/HistoryPlaceTitle.vue'

/**
 * The window's history as one trail: earlier places above, the current one marked, places ahead
 * below. Focus opens on the place one back, so Enter at once equals Back. The arrows in its head
 * show only where the header's cell has folded the rocker's own arrows away.
 */
const props = defineProps<{ places: TrailSides; canGoBack: boolean; canGoForward: boolean }>()

const emit = defineEmits<{ jump: [position: number]; travel: [direction: HistoryDirection]; close: [] }>()

const panel = ref<HTMLElement | null>(null)
const view = computed(() => trailViewOf(props.places))

function contextLine(place: Place): string | null {
  if (!place.gone) return place.context
  return place.context === null ? 'deleted since you were there' : `${place.context} · deleted since you were there`
}

function pick(row: TrailRow): void {
  if (isPickable(row)) emit('jump', row.position)
}

function pickableRows(): HTMLElement[] {
  return Array.from(panel.value?.querySelectorAll<HTMLElement>('[data-pickable="true"]') ?? [])
}

function rowAt(position: number): HTMLElement | null {
  return panel.value?.querySelector<HTMLElement>(`[data-position="${position}"]`) ?? null
}

function openingRow(): TrailRow | undefined {
  const pickable = view.value.rows.filter(isPickable)
  return pickable.findLast((row) => row.distance < 0) ?? pickable.find((row) => row.distance > 0)
}

function focusOpening(): void {
  const row = openingRow()
  const target = row === undefined ? panel.value : rowAt(row.position)
  target?.focus()
}

function moveFocus(step: 1 | -1): void {
  const rows = pickableRows()
  const focused = rows.findIndex((row) => row === document.activeElement)
  if (focused < 0) return focusOpening()
  rows[Math.min(rows.length - 1, Math.max(0, focused + step))]?.focus()
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    emit('close')
    return
  }
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
  event.preventDefault()
  moveFocus(event.key === 'ArrowDown' ? 1 : -1)
}

onMounted(focusOpening)
</script>

<template>
  <div
    ref="panel"
    class="absolute left-0 top-full z-(--z-overlay) mt-1.5 w-[min(400px,calc(100vw-24px))] origin-top-left rounded-card border border-border-strong bg-surface p-1 shadow-(--shadow-lift) outline-none"
    role="menu"
    aria-label="History of this window"
    tabindex="-1"
    data-testid="history-trail"
    @keydown="onKeydown"
  >
    <div class="flex items-center gap-2 px-2.5 py-1.5 text-caption text-text-subtle">
      <span>This window</span>
      <span class="hidden items-center gap-0.5 @max-[13rem]:flex" data-testid="history-trail-arrows">
        <button type="button" class="head-key focus-ring" :disabled="!canGoBack" aria-label="Back" @click="emit('travel', 'back')">
          <svg class="size-3" viewBox="0 0 12 12" fill="none" aria-hidden="true">
            <path d="M7.4 2.6 4 6l3.4 3.4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>
        <button type="button" class="head-key focus-ring" :disabled="!canGoForward" aria-label="Forward" @click="emit('travel', 'forward')">
          <svg class="size-3" viewBox="0 0 12 12" fill="none" aria-hidden="true">
            <path d="M4.6 2.6 8 6 4.6 9.4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>
      </span>
      <span class="ml-auto tabular-nums" data-testid="history-trail-count">
        {{ places.back.length }} back · {{ places.forward.length }} ahead
      </span>
    </div>

    <p v-if="view.olderCut > 0" class="cut" data-testid="history-trail-older">
      + {{ view.olderCut }} older {{ view.olderCut === 1 ? 'place' : 'places' }} · Back reaches them
    </p>

    <div class="trail">
      <button
        v-for="row in view.rows"
        :key="row.position"
        type="button"
        role="menuitem"
        tabindex="-1"
        class="trail-row focus-ring-inset"
        :class="{ here: row.distance === 0, ahead: row.distance > 0, gone: row.place.gone }"
        :aria-disabled="isPickable(row) ? undefined : 'true'"
        :aria-current="row.distance === 0 ? 'location' : undefined"
        :aria-label="spokenRow(row)"
        :data-position="row.position"
        :data-pickable="isPickable(row)"
        :data-kind="row.place.kind"
        data-testid="history-trail-row"
        @click="pick(row)"
      >
        <span class="trail-node"><HistoryPlaceGlyph :kind="row.place.kind" /></span>
        <span class="trail-title truncate" :class="{ 'row-span-2': !contextLine(row.place) }">
          <HistoryPlaceTitle :place="row.place" />
          <span v-if="row.place.gone" class="gone-tag">deleted</span>
        </span>
        <span class="trail-distance">{{ distanceLabel(row.distance) }}</span>
        <span v-if="contextLine(row.place)" class="trail-context truncate">{{ contextLine(row.place) }}</span>
      </button>
    </div>

    <p v-if="view.aheadCut > 0" class="cut" data-testid="history-trail-ahead">+ {{ view.aheadCut }} more ahead</p>

    <div class="mt-1 flex flex-wrap gap-x-3 gap-y-1.5 border-t border-border px-2.5 pb-1.5 pt-2 text-caption text-text-subtle">
      <span><kbd>↑</kbd> further back</span>
      <span><kbd>↓</kbd> forward</span>
      <span><kbd>↵</kbd> jump</span>
      <span><kbd>esc</kbd> close</span>
    </div>
  </div>
</template>

<style scoped>
.head-key {
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border-radius: var(--radius-control);
  color: var(--color-text-muted);
  transition:
    background-color var(--motion-quick) ease,
    color var(--motion-quick) ease;
}

.head-key:hover:not(:disabled) {
  background: var(--color-surface-hover);
  color: var(--color-text);
}

.head-key:disabled {
  opacity: 0.35;
  cursor: default;
}

.cut {
  padding: 6px 10px 4px 42px;
  font-size: var(--text-caption);
  color: var(--color-text-subtle);
}

.trail {
  position: relative;
}

/* The spine runs through the nodes, from the first place's middle to the last's. */
.trail::before {
  content: '';
  position: absolute;
  left: 18.5px;
  top: 22px;
  bottom: 22px;
  width: 1px;
  background: var(--color-border-strong);
}

/*
 * A place's tone says what kind of record it was, from the jewel ring kept clear of amber, cyan and
 * the status colours. Project pages, screens and sessions stay grey: they are where the reader was.
 */
.trail-row {
  --node-ground: var(--color-surface);
  --place-tone: var(--color-text-muted);
  display: grid;
  grid-template-columns: 22px minmax(0, 1fr) auto;
  column-gap: 12px;
  row-gap: 2px;
  align-items: center;
  width: 100%;
  min-height: 44px;
  padding: 6px 10px 6px 8px;
  border-radius: var(--radius-control);
  text-align: left;
  transition: background-color var(--motion-quick) ease;
}

.trail-row:not([aria-disabled='true']):hover,
.trail-row:not([aria-disabled='true']):focus-visible {
  --node-ground: var(--color-surface-hover);
  background: var(--node-ground);
}

.trail-row[aria-disabled='true'] {
  cursor: default;
}

.trail-row[data-kind='screen'] {
  --place-tone: var(--color-text-subtle);
}

.trail-row[data-kind='task'] {
  --place-tone: var(--color-tag-cerulean);
}

.trail-row[data-kind='plan'] {
  --place-tone: var(--color-tag-teal);
}

.trail-row[data-kind='decision'] {
  --place-tone: var(--color-kind-decision);
}

.trail-row[data-kind='deviation'] {
  --place-tone: var(--color-tag-tangerine);
}

.trail-row[data-kind='note'] {
  --place-tone: var(--color-kind-custom);
}

.trail-row[data-kind='knowledge'] {
  --place-tone: var(--color-tag-violet);
}

.trail-row[data-kind='diagram'] {
  --place-tone: var(--color-tag-moss);
}

.trail-row:is(
    [data-kind='task'],
    [data-kind='plan'],
    [data-kind='decision'],
    [data-kind='deviation'],
    [data-kind='note'],
    [data-kind='knowledge'],
    [data-kind='diagram']
  ):not(.gone)
  :deep(.place-word) {
  color: var(--place-tone);
}

.trail-title :deep(.place-separator) {
  color: var(--color-text-subtle);
}

.trail-node {
  grid-row: span 2;
  display: grid;
  place-items: center;
  align-self: stretch;
  position: relative;
  color: var(--place-tone);
}

/* The tile is opaque, so it cuts the spine where the place sits. */
.trail-node :deep(svg) {
  box-sizing: content-box;
  padding: 3px;
  border-radius: var(--radius-control);
  background: color-mix(in srgb, var(--place-tone) 16%, var(--node-ground));
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--place-tone) 34%, transparent);
  transition: background-color var(--motion-quick) ease;
}

.trail-row.gone .trail-node {
  color: var(--color-text-subtle);
}

.trail-row.gone .trail-node :deep(svg) {
  background: var(--node-ground);
  box-shadow: none;
  outline: 1px dashed var(--color-border-strong);
  outline-offset: -1px;
}

.trail-title {
  font-weight: 500;
  color: var(--color-text);
}

.trail-distance {
  grid-column: 3;
  grid-row: 1 / span 2;
  font-family: var(--font-mono);
  font-size: var(--text-caption);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  color: var(--color-text-subtle);
}

.trail-context {
  grid-column: 2;
  font-size: var(--text-caption);
  color: var(--color-text-subtle);
}

.trail-row.ahead .trail-title {
  color: var(--color-text-muted);
}

.trail-row.here {
  --node-ground: color-mix(in srgb, var(--color-accent) 14%, var(--color-surface));
  background: var(--color-accent-soft);
}

.trail-row.here .trail-distance {
  color: var(--color-accent-strong);
}

.trail-row.gone .trail-title {
  font-weight: 400;
  color: var(--color-text-subtle);
}

.gone-tag {
  display: inline-flex;
  align-items: center;
  height: 18px;
  margin-left: 8px;
  padding: 0 6px;
  border: 1px solid var(--color-border-strong);
  border-radius: 9999px;
  vertical-align: 1px;
  font-size: var(--text-micro);
  font-weight: 400;
  color: var(--color-text-muted);
}
</style>
