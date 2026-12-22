<script setup lang="ts">
export type TalkGlyphName = 'talk' | 'microphone' | 'pick' | 'fold' | 'unfold' | 'problem'

defineProps<{ name: TalkGlyphName }>()

const STROKES: Readonly<Record<TalkGlyphName, string>> = {
  talk: 'M3.4 2.6h9.2A1.4 1.4 0 0 1 14 4v6.2a1.4 1.4 0 0 1-1.4 1.4H7.4l-3 2.4v-2.4h-1A1.4 1.4 0 0 1 2 10.2V4a1.4 1.4 0 0 1 1.4-1.4ZM5.6 6.3v1.6M8 5.2V9M10.4 6.3v1.6',
  microphone: 'M8 1.75a2.5 2.5 0 0 1 2.5 2.5v3a2.5 2.5 0 0 1-5 0v-3A2.5 2.5 0 0 1 8 1.75ZM3.25 7.5a4.75 4.75 0 0 0 9.5 0M8 12.25v2M5.75 14.25h4.5',
  pick: 'M8 1.5v3M8 11.5v3M1.5 8h3M11.5 8h3M8 3.8a4.2 4.2 0 1 1 0 8.4 4.2 4.2 0 0 1 0-8.4Z',
  fold: 'M3.5 6 8 10.5 12.5 6',
  unfold: 'M3.5 10 8 5.5l4.5 4.5',
  problem: 'M8 5v3.5M8 11h.01M8 2a6 6 0 1 1 0 12A6 6 0 0 1 8 2Z'
}
</script>

<template>
  <svg class="size-3.75 shrink-0" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path :d="STROKES[name]" />
  </svg>
</template>
