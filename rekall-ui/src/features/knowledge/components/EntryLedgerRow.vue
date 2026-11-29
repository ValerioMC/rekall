<script setup lang="ts">
import { RouterLink } from 'vue-router'
import EntryAddress from '@/features/knowledge/components/EntryAddress.vue'
import EntryEditKey from '@/features/knowledge/components/EntryEditKey.vue'
import EntryOpenKey from '@/features/knowledge/components/EntryOpenKey.vue'
import TaskCodeChip from '@/features/knowledge/components/TaskCodeChip.vue'
import type { Entry } from '@/features/knowledge/model/entry'

/** One entry in the project-wide list. A narrow pane drops the page and source columns, naming the page under the entry. */
defineProps<{ entry: Entry; pageTitle: string; pagePath: string }>()

const emit = defineEmits<{ edit: []; delete: [] }>()
</script>

<template>
  <div class="knowledge-ledger-row min-h-13 border-b border-border py-1.5 hover:bg-surface-raised" role="row" :data-testid="`entry-row-${entry.id}`">
    <div class="min-w-0" role="cell">
      <p class="text-body font-medium text-text">{{ entry.name }}</p>
      <p v-if="entry.note" class="text-small text-text-subtle">{{ entry.note }}</p>
      <p class="text-caption text-text-subtle @[920px]:hidden">on <RouterLink :to="pagePath" class="focus-ring rounded-key text-text-muted hover:text-text">{{ pageTitle }}</RouterLink></p>
    </div>
    <div class="min-w-0" role="cell">
      <EntryAddress :address="entry.address" />
      <p v-if="entry.connectionLabel" class="text-caption text-text-subtle">via {{ entry.connectionLabel }}</p>
    </div>
    <div class="min-w-0" role="cell">
      <span v-if="entry.environment" class="inline-block max-w-full truncate rounded-key border border-border-strong px-1.5 py-0.5 text-micro leading-none text-text-muted">{{ entry.environment }}</span>
      <span v-else class="text-small text-text-subtle">none</span>
    </div>
    <div class="hidden min-w-0 truncate text-small @[920px]:block" role="cell">
      <RouterLink :to="pagePath" class="focus-ring rounded-key text-text hover:underline">{{ pageTitle }}</RouterLink>
    </div>
    <div class="hidden min-w-0 @[920px]:block" role="cell">
      <TaskCodeChip v-if="entry.sourceTaskCode" :code="entry.sourceTaskCode" />
      <span v-else class="text-small text-text-subtle">you</span>
    </div>
    <div class="flex justify-end gap-0.5" role="cell">
      <EntryOpenKey :entry="entry" />
      <EntryEditKey :name="entry.name" @edit="emit('edit')" />
      <button
        type="button"
        class="focus-ring grid size-7 shrink-0 cursor-pointer place-items-center rounded-key text-text-muted transition-colors duration-(--motion-quick) hover:bg-danger-soft hover:text-danger"
        :aria-label="`Delete ${entry.name}`"
        title="Delete"
        data-testid="entry-delete"
        @click="emit('delete')"
      >
        <svg class="size-3.5" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 9h5.8l.6-9" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </button>
    </div>
  </div>
</template>
