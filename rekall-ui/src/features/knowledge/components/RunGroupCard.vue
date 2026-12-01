<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import KnowledgeGlyph from '@/features/knowledge/components/KnowledgeGlyph.vue'
import { relativeTime } from '@/common/format/relative-time'
import { verbOf } from '@/features/knowledge/lib/change-words'
import { countByStatus, type RestructureRun } from '@/features/knowledge/lib/restructure-runs'

/** A restructure that waits, as one card: what it does in a few words, and one key that applies it all so it can be tried and reverted. */
const props = defineProps<{ run: RestructureRun; to: string; busy: boolean }>()

const emit = defineEmits<{ apply: [] }>()

const waiting = computed(() => props.run.changes.filter((change) => change.status === 'WAITING'))
const count = computed(() => countByStatus(props.run.changes, 'WAITING'))
const summary = computed(() => {
  const counts = new Map<string, number>()
  for (const change of waiting.value) counts.set(verbOf(change), (counts.get(verbOf(change)) ?? 0) + 1)
  return [...counts.entries()].map(([verb, times]) => `${times} ${verb.toLowerCase()}`).join(', ')
})
</script>

<template>
  <article class="rounded-card border border-border-strong bg-surface-raised shadow-[var(--shadow-raised)]" data-testid="run-group">
    <div class="grid grid-cols-[136px_minmax(0,1fr)_auto] items-start gap-3.5 px-4 py-3">
      <span class="inline-flex items-center gap-1.5 pt-0.5 text-small text-text-muted">
        <KnowledgeGlyph shape="CHANGES" class="size-3.5" />
        Restructure
      </span>
      <div class="min-w-0">
        <h3 class="text-title font-semibold text-text">{{ count }} changes from one session</h3>
        <div class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-small text-text-muted">
          <span>from Restructure</span>
          <span class="text-text-subtle">{{ relativeTime(run.proposedAt) }}</span>
        </div>
        <p class="mt-1.5 max-w-[75ch] text-small text-text-muted">
          {{ summary }}. Apply them to see the result: you can revert all of it, or one change at a time.
        </p>
      </div>
      <div class="flex items-center gap-2">
        <RouterLink v-slot="{ href, navigate }" :to="to" custom>
          <a :href="href" class="focus-ring inline-flex h-8 items-center rounded-control px-3.5 text-body text-text-muted hover:text-text" data-testid="run-group-look" @click="navigate">
            Look at the {{ count }}
          </a>
        </RouterLink>
        <AppButton :disabled="busy" data-testid="run-group-apply" @click="emit('apply')">Apply all {{ count }}</AppButton>
      </div>
    </div>
  </article>
</template>
