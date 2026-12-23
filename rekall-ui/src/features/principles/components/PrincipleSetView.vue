<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import AppEmptyState from '@/components/ui/AppEmptyState.vue'
import { excerptOf, formatCount, setCharacters, setUseDetail } from '@/features/principles/lib/principle-copy'
import type { PrincipleSet } from '@/features/principles/model/principles'
import type { PrincipleId } from '@/model/branded'

const props = defineProps<{
  set: PrincipleSet
}>()

const emit = defineEmits<{
  newPrinciple: []
  editSet: []
  deleteSet: []
  openPrinciple: [principleId: PrincipleId]
}>()

const totalCharacters = computed(() => setCharacters(props.set))
const summaryLine = computed(() => {
  const count = props.set.principles.length
  const countLabel = `${formatCount(count)} ${count === 1 ? 'principle' : 'principles'}, ${formatCount(totalCharacters.value)} characters`
  return props.set.description ? `${props.set.description} · ${countLabel}` : countLabel
})
</script>

<template>
  <section class="flex min-h-0 min-w-0 flex-1 flex-col bg-canvas" :aria-label="set.name">
    <header class="flex shrink-0 flex-wrap items-start justify-between gap-3 border-b border-border px-6 py-4">
      <div class="min-w-0 flex-1">
        <h2 class="truncate text-heading font-semibold tracking-[-0.015em] text-text" data-testid="set-heading">
          {{ set.name }}
        </h2>
        <p class="mt-1 text-small text-text-muted">{{ summaryLine }}</p>
      </div>

      <div class="flex shrink-0 items-center gap-2">
        <AppButton size="md" variant="primary" data-testid="set-new-principle" @click="emit('newPrinciple')">
          <svg class="size-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
          New principle
        </AppButton>
        <AppButton size="md" variant="secondary" data-testid="set-edit" @click="emit('editSet')">
          <svg class="size-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M5 19l1-4L16 5l3 3L9 18l-4 1M14 7l3 3" />
          </svg>
          <span>Edit set</span>
        </AppButton>
        <AppButton
          size="icon"
          variant="danger-quiet"
          aria-label="Delete set"
          title="Delete set"
          data-testid="set-delete"
          @click="emit('deleteSet')"
        >
          <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12M10.5 10.5v5M13.5 10.5v5" />
          </svg>
        </AppButton>
      </div>
    </header>

    <div class="flex min-h-0 flex-1 overflow-hidden @max-[52rem]/principles:flex-col @max-[52rem]/principles:overflow-y-auto">
      <div class="min-h-0 min-w-0 flex-1 overflow-y-auto px-6 py-5 @max-[52rem]/principles:overflow-visible">
        <div v-if="set.principles.length > 0" class="overflow-hidden rounded-card border border-border bg-surface">
          <div class="grid grid-cols-[minmax(0,1fr)_6rem] items-center gap-4 border-b border-border bg-canvas px-4 py-2 text-caption font-medium text-text-subtle">
            <span>Principle</span>
            <span class="text-right">Characters</span>
          </div>

          <button
            v-for="principle in set.principles"
            :key="principle.id"
            type="button"
            class="focus-ring flat-control-feedback grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_6rem] items-center gap-4 border-b border-border px-4 py-3 text-left transition-colors duration-(--motion-quick) last:border-b-0 hover:bg-surface-hover"
            :data-testid="`set-principle-row-${principle.id}`"
            @click="emit('openPrinciple', principle.id)"
          >
            <span class="min-w-0">
              <span class="block truncate text-body font-semibold text-text">{{ principle.title }}</span>
              <span v-if="excerptOf(principle.bodyMarkdown)" class="mt-0.5 block truncate text-small text-text-muted">
                {{ excerptOf(principle.bodyMarkdown) }}
              </span>
            </span>
            <span class="text-right font-mono text-small tabular-nums text-text-muted">
              {{ formatCount(principle.bodyMarkdown.length) }}
            </span>
          </button>
        </div>

        <div v-else class="grid place-items-center rounded-card border border-dashed border-border p-10">
          <AppEmptyState
            title="No principles in this set yet"
            description="Add a rule on how code must be written. Any project that adopts this set receives it in every session."
          >
            <AppButton size="sm" variant="primary" data-testid="set-empty-new-principle" @click="emit('newPrinciple')">
              New principle
            </AppButton>
          </AppEmptyState>
        </div>
      </div>

      <aside
        class="w-64 shrink-0 overflow-y-auto border-l border-border bg-surface px-4 py-5 @max-[52rem]/principles:w-full @max-[52rem]/principles:overflow-visible @max-[52rem]/principles:border-l-0 @max-[52rem]/principles:border-t"
        aria-label="Projects using this set"
      >
        <h3 class="mb-3 text-caption font-semibold uppercase tracking-wide text-text-subtle">Used by</h3>
        <div v-if="set.usedBy.length > 0" class="space-y-1">
          <RouterLink
            v-for="use in set.usedBy"
            :key="use.projectId"
            :to="`/projects/${use.projectId}/principles`"
            class="focus-ring flat-control-feedback flex items-center gap-2 rounded-control px-2.5 py-2 text-small transition-colors duration-(--motion-quick) hover:bg-surface-hover"
            :data-testid="`set-used-by-${use.projectId}`"
          >
            <span class="min-w-0 flex-1 truncate font-medium text-text">{{ use.projectTitle }}</span>
            <span class="shrink-0 text-caption text-text-subtle">{{ setUseDetail(set, use) }}</span>
            <svg class="size-3.5 shrink-0 text-text-subtle" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </RouterLink>
        </div>
        <p v-else class="text-small text-text-subtle">No project uses this set yet.</p>
      </aside>
    </div>
  </section>
</template>
