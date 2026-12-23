<script setup lang="ts">
import HistoryPlaceGlyph from '@/components/shell/HistoryPlaceGlyph.vue'
import TalkPick from '@/features/talk/components/TalkPick.vue'
import { repeatsScreen } from '@/features/talk/lib/passages'
import { placeKind } from '@/features/talk/lib/place-kind'
import { placeTitle } from '@/features/talk/lib/place-title'
import type { SaidPassage } from '@/features/talk/model/talk'

/** A message sent from the draft, read as places and words rather than as the text Claude receives. */
defineProps<{ passages: readonly SaidPassage[] }>()
</script>

<template>
  <ol class="talk-said grid gap-2.5 rounded-card bg-surface-raised px-3 py-2.5" aria-label="You said" data-testid="talk-said">
    <li v-for="(passage, index) in passages" :key="index" class="grid min-w-0 justify-items-start gap-0.75">
      <span v-if="!repeatsScreen(passages, index)" class="flex max-w-full min-w-0 items-center gap-1.5 text-caption font-medium text-text-muted">
        <HistoryPlaceGlyph :kind="placeKind(passage.place)" class="!size-3.25" />
        <span class="truncate" data-testid="talk-said-place">{{ placeTitle(passage.place) }}</span>
      </span>
      <TalkPick v-if="passage.pointed" :pointed="passage.pointed" />
      <p v-if="passage.words" class="max-w-full wrap-anywhere whitespace-pre-wrap text-text">{{ passage.words }}</p>
    </li>
  </ol>
</template>

<style scoped>
.talk-said {
  --talk-pick: var(--color-surface);
}
</style>
