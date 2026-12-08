<script setup lang="ts">
import type { PlaceKind } from '@/common/shell/history-place'

/** What a place of the history trail is, one shape per kind. Its tone and tile belong to the trail. */
defineProps<{ kind: PlaceKind }>()

interface GlyphStroke {
  readonly d: string
  readonly dashed?: boolean
}

const STROKES: Readonly<Record<PlaceKind, readonly GlyphStroke[]>> = {
  task: [{ d: 'M4.5 2.5h7a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2ZM5.2 8.2l1.9 1.8 3.7-4' }],
  plan: [{ d: 'M2.3 4.2l1.3 1.3 2.2-2.4M8 4.5h5.7M2.3 10.2l1.3 1.3 2.2-2.4M8 10.5h5.7' }],
  decision: [{ d: 'M8 14.2V8.6M8 8.6 3.6 3.4M8 8.6l4.4-5.2M3.2 6.2V3h3.1M12.8 6.2V3H9.7' }],
  deviation: [{ d: 'M5 14V2', dashed: true }, { d: 'M5 11.5c0-3.2 6.5-2.8 6.5-6.8V2.4M9.2 4.6l2.3-2.3 2.3 2.3' }],
  note: [{ d: 'M3.5 2h6l3 3v9h-9ZM9.5 2v3h3M6 8h4M6 10.8h2.8' }],
  knowledge: [{ d: 'M8 4C6.5 2.8 4.5 2.5 2 2.8v9.7c2.5-.3 4.5 0 6 1.2 1.5-1.2 3.5-1.5 6-1.2V2.8c-2.5-.3-4.5 0-6 1.2Zm0 0v9.7' }],
  diagram: [
    {
      d: 'M2.8 2h3a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1h-3a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1ZM10.2 10h3a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1h-3a1 1 0 0 1-1-1v-2a1 1 0 0 1 1-1ZM4.3 6v6h4.9'
    }
  ],
  session: [
    { d: 'M3.3 2.8h9.4a1.5 1.5 0 0 1 1.5 1.5v7.4a1.5 1.5 0 0 1-1.5 1.5H3.3a1.5 1.5 0 0 1-1.5-1.5V4.3a1.5 1.5 0 0 1 1.5-1.5ZM4.6 6.4l2 1.7-2 1.7M8.4 10h3' }
  ],
  project: [{ d: 'M2 4.5c0-.6.4-1 1-1h3.2l1.4 1.6H13c.6 0 1 .4 1 1v6.4c0 .6-.4 1-1 1H3c-.6 0-1-.4-1-1z' }],
  screen: [{ d: 'M3.5 3h9a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 11.5v-7A1.5 1.5 0 0 1 3.5 3ZM2 6h12' }]
}
</script>

<template>
  <svg
    class="size-3.5 shrink-0"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    stroke-width="1.3"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    :data-kind="kind"
  >
    <path v-for="stroke in STROKES[kind]" :key="stroke.d" :d="stroke.d" :stroke-dasharray="stroke.dashed ? '1.6 2' : undefined" />
  </svg>
</template>
