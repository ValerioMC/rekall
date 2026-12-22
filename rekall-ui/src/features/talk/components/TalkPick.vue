<script setup lang="ts">
import TalkGlyph from '@/features/talk/components/TalkGlyph.vue'
import { elementWord } from '@/features/talk/lib/element-word'
import type { PointedElement } from '@/features/talk/model/talk'

defineProps<{ pointed: PointedElement; bare?: boolean }>()
</script>

<template>
  <span
    class="inline-flex max-w-full items-center gap-1.5 rounded-key bg-(--talk-pick,var(--color-surface-raised)) px-1.75 py-0.5 text-small text-text shadow-[inset_0_0_0_1px_var(--color-border-strong)]"
    data-testid="talk-pick"
  >
    <TalkGlyph v-if="!bare" name="pick" class="!size-3 text-text-muted" />
    <span class="truncate">{{ pointed.label }}</span>
    <span class="shrink-0 text-text-muted">{{ elementWord(pointed.tag) }}</span>
  </span>
</template>
