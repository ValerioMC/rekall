<script setup lang="ts">
/**
 * The foot of the article: back and forth one step, play, where the reader is, and the calls
 * stepped into, each one a way back out.
 */
defineProps<{
  position: number
  count: number
  playing: boolean
  onScenario: boolean
  /** The sheet the walkthrough started on, then each call stepped into. */
  trail: readonly string[]
}>()

const emit = defineEmits<{ previous: []; next: []; toggle: []; backTo: [depth: number] }>()

const KEY = 'focus-ring grid size-8 shrink-0 place-items-center rounded-control border border-border bg-surface-raised text-text-muted shadow-key transition-colors hover:bg-surface-hover hover:text-text'
</script>

<template>
  <div class="shrink-0 border-t border-border bg-canvas px-3 py-2" role="group" aria-label="Walkthrough" data-testid="walkthrough-transport">
    <nav v-if="trail.length > 1" class="mb-1.5 flex min-w-0 items-center gap-1 text-caption" aria-label="Calls stepped into">
      <template v-for="(stop, depth) in trail" :key="depth">
        <svg v-if="depth > 0" viewBox="0 0 12 12" class="size-3 shrink-0 text-text-subtle" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" aria-hidden="true"><path d="m4.5 2.5 3.5 3.5-3.5 3.5" /></svg>
        <button v-if="depth < trail.length - 1" class="focus-ring max-w-[160px] truncate rounded-key px-1 font-mono text-text-muted hover:text-text" data-testid="walkthrough-trail" @click="emit('backTo', depth)">{{ stop }}</button>
        <span v-else class="min-w-0 truncate font-mono font-semibold text-text" aria-current="step">{{ stop }}</span>
      </template>
    </nav>
    <div class="flex items-center gap-1.5">
      <button :class="KEY" title="Previous step (←)" aria-label="Previous step" data-testid="walkthrough-previous" @click="emit('previous')">
        <svg viewBox="0 0 16 16" class="size-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m10 3.5-4.5 4.5 4.5 4.5" /></svg>
      </button>
      <button
        :class="[KEY, playing && 'text-accent-strong']"
        :title="playing ? 'Pause (Space)' : 'Play (Space)'"
        :aria-label="playing ? 'Pause' : 'Play'"
        :aria-pressed="playing"
        data-testid="walkthrough-toggle"
        @click="emit('toggle')"
      >
        <svg v-if="playing" viewBox="0 0 16 16" class="size-4" fill="currentColor" aria-hidden="true"><rect x="4" y="3.5" width="2.6" height="9" rx="0.8" /><rect x="9.4" y="3.5" width="2.6" height="9" rx="0.8" /></svg>
        <svg v-else viewBox="0 0 16 16" class="size-4" fill="currentColor" aria-hidden="true"><path d="M5 3.3v9.4c0 .5.5.8.9.5l7-4.7c.4-.3.4-.8 0-1.1l-7-4.6c-.4-.3-.9 0-.9.5Z" /></svg>
      </button>
      <span class="flex-1 text-center text-caption text-text-subtle" data-testid="walkthrough-counter">
        <template v-if="count === 0">–</template>
        <template v-else-if="onScenario">{{ count }} steps · press <kbd>→</kbd> to start</template>
        <template v-else>Step <b class="font-medium tabular-nums text-text">{{ position + 1 }}</b> of {{ count }}</template>
      </span>
      <button :class="KEY" title="Next step (→)" aria-label="Next step" data-testid="walkthrough-next" @click="emit('next')">
        <svg viewBox="0 0 16 16" class="size-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 3.5 4.5 4.5L6 12.5" /></svg>
      </button>
    </div>
  </div>
</template>
