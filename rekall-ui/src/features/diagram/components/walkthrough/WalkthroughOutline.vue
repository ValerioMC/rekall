<script setup lang="ts">
import { computed, ref } from 'vue'
import { searchBeats, type SearchHit } from '@/features/diagram/lib/walkthrough/walkthrough-search'
import type { BeatChapter, WalkthroughBeat } from '@/features/diagram/lib/walkthrough/walkthrough-beats'
import type { CodeLinks } from '@/features/diagram/model/diagram'

/**
 * Where the reader is in a long walkthrough, kept above the article: one segment per chapter of
 * the open sheet, the chapter being read, and a search over the steps, their values and files.
 * Inside a call stepped into, one key leads back to the main sequence.
 */
const props = defineProps<{
  chapters: readonly BeatChapter[]
  chapter: number
  beats: readonly WalkthroughBeat[]
  links: CodeLinks
  depth: number
}>()

const emit = defineEmits<{ go: [index: number]; leave: [] }>()

const field = ref<HTMLInputElement | null>(null)
const query = ref('')

const segments = computed(() =>
  props.chapters.flatMap((chapter, index) => (chapter.title === null ? [] : [{ chapter, index, failure: chapter.kind === 'failure' }]))
)
const numberOf = computed(() => new Map(segments.value.map((segment, position) => [segment.index, position + 1])))
const current = computed(() => props.chapters[props.chapter]?.title ?? null)
const hits = computed(() => searchBeats(props.beats, props.links, query.value))

function goToChapter(chapter: BeatChapter): void {
  const first = chapter.beats[0]
  if (first !== undefined) emit('go', first)
}

function play(hit: SearchHit): void {
  emit('go', hit.index)
  clear()
}

function playFirst(): void {
  const first = hits.value[0]
  if (first) play(first)
}

function clear(): void {
  query.value = ''
  field.value?.blur()
}

defineExpose({ focusSearch: () => field.value?.focus() })
</script>

<template>
  <nav class="outline-bar" aria-label="Outline" data-testid="walkthrough-outline">
    <div class="flex items-center gap-2">
      <button v-if="depth > 1" type="button" class="leave focus-ring" data-testid="outline-leave" @click="emit('leave')">
        <svg viewBox="0 0 16 16" class="size-3.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3.5 5.5 8l4.5 4.5" /></svg>
        Main sequence
      </button>
      <ol v-if="segments.length > 0" class="segments">
        <li v-for="segment in segments" :key="segment.index" class="min-w-[18px] flex-1">
          <button
            type="button"
            class="segment focus-ring"
            :class="{ 'is-here': segment.index === chapter, 'is-done': segment.index < chapter, 'is-failure': segment.failure }"
            :aria-current="segment.index === chapter ? 'step' : undefined"
            :title="segment.chapter.title ?? undefined"
            data-testid="outline-segment"
            @click="goToChapter(segment.chapter)"
          >
            {{ segment.failure ? '!' : numberOf.get(segment.index) }}
          </button>
        </li>
      </ol>
    </div>
    <p v-if="current" class="truncate text-small text-text-muted" data-testid="outline-current">{{ current }}</p>
    <div class="search">
      <svg viewBox="0 0 16 16" class="search-icon size-3.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><circle cx="7" cy="7" r="4.5" /><path d="m10.5 10.5 3 3" /></svg>
      <input
        ref="field"
        v-model="query"
        type="search"
        class="focus-ring"
        placeholder="Search steps, values and files"
        aria-label="Search the walkthrough"
        aria-controls="outline-results"
        :aria-expanded="query.trim().length > 0"
        data-testid="outline-search"
        @keydown.enter.prevent="playFirst"
        @keydown.esc.prevent.stop="clear"
      />
      <kbd class="search-key" aria-hidden="true">/</kbd>
      <div v-if="query.trim().length > 0" id="outline-results" class="results" data-testid="outline-results">
        <p v-if="hits.length === 0" class="px-2 py-2 text-small text-text-subtle">No step mentions “{{ query.trim() }}”.</p>
        <button v-for="hit in hits" :key="hit.index" type="button" class="result focus-ring" data-testid="outline-hit" @click="play(hit)">
          <span class="result-key">{{ hit.key }}</span>
          <span class="truncate text-small text-text">{{ hit.call }}</span>
          <span class="result-snippet">
            <span class="text-text-subtle">{{ hit.field }} · </span>{{ hit.before }}<mark>{{ hit.match }}</mark>{{ hit.after }}
          </span>
        </button>
      </div>
    </div>
  </nav>
</template>

<style scoped>
.outline-bar {
  display: grid;
  flex-shrink: 0;
  gap: 6px;
  padding: 8px 12px 8px 16px;
  border-bottom: 1px solid var(--color-border);
  background: var(--color-canvas);
}

.segments {
  display: flex;
  flex: 1;
  gap: 3px;
  min-width: 0;
}

.segment {
  display: grid;
  place-items: center;
  width: 100%;
  height: 22px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-key);
  font-family: var(--font-mono);
  font-size: var(--text-micro);
  font-weight: 500;
  color: var(--color-text-subtle);
  background: var(--color-surface);
  transition:
    background-color var(--motion-quick) ease,
    color var(--motion-quick) ease;
}

.segment.is-done {
  color: color-mix(in srgb, var(--color-accent) 70%, var(--color-text-subtle));
}

.segment.is-failure {
  color: var(--color-danger);
}

.segment.is-here {
  border-color: var(--color-accent);
  background: var(--color-accent);
  color: var(--color-accent-ink);
}

.segment:hover:not(.is-here) {
  background: var(--color-surface-raised);
  color: var(--color-text);
}

.leave {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  gap: 4px;
  height: 22px;
  padding: 0 8px 0 4px;
  border-radius: var(--radius-key);
  font-size: var(--text-small);
  color: var(--color-text-muted);
}

.leave:hover {
  background: var(--color-surface-raised);
  color: var(--color-text);
}

.search {
  position: relative;
}

.search input {
  width: 100%;
  height: 28px;
  padding: 0 28px;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-control);
  background: var(--color-surface);
  font-size: var(--text-small);
  color: var(--color-text);
}

.search input::placeholder {
  color: var(--color-text-subtle);
}

.search-icon {
  position: absolute;
  top: 7px;
  left: 8px;
  color: var(--color-text-subtle);
}

.search-key {
  position: absolute;
  top: 5px;
  right: 6px;
}

.results {
  position: absolute;
  z-index: 20;
  top: 32px;
  right: 0;
  left: 0;
  max-height: 320px;
  overflow: auto;
  padding: 4px;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-card);
  background: var(--color-surface-raised);
  box-shadow: var(--shadow-modal);
}

.result {
  display: grid;
  grid-template-columns: 44px minmax(0, 1fr);
  gap: 2px 8px;
  width: 100%;
  padding: 6px 8px;
  border-radius: var(--radius-control);
  text-align: left;
}

.result:hover,
.result:focus-visible {
  background: var(--color-surface-hover);
}

.result-key {
  font-family: var(--font-mono);
  font-size: var(--text-caption);
  font-weight: 500;
  color: var(--color-text-muted);
}

.result-snippet {
  grid-column: 2;
  overflow: hidden;
  font-size: var(--text-caption);
  white-space: nowrap;
  text-overflow: ellipsis;
  color: var(--color-text-muted);
}

.result-snippet mark {
  border-radius: 2px;
  background: var(--color-surface-hover);
  color: var(--color-text);
  font-weight: 600;
}
</style>
