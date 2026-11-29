<script setup lang="ts">
import { ref } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import TaskCodeChip from '@/features/knowledge/components/TaskCodeChip.vue'
import { relativeTime } from '@/common/format/relative-time'
import { verbOf } from '@/features/knowledge/lib/change-words'
import type { SettledChange } from '@/features/knowledge/model/change'

/** The decided changes, folded away until asked for; an accepted removal can be brought back from here. */
defineProps<{ changes: readonly SettledChange[]; busy: boolean }>()

const emit = defineEmits<{ restore: [change: SettledChange] }>()

const open = ref(false)
</script>

<template>
  <section aria-label="Settled changes" class="flex flex-col items-start gap-1.5">
    <AppButton size="sm" variant="ghost" :aria-expanded="open" data-testid="settled-toggle" @click="open = !open">
      <svg class="size-3 transition-transform duration-(--motion-quick)" :class="open ? '' : '-rotate-90'" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="m4 6 4 4 4-4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
      Settled {{ changes.length }}
    </AppButton>
    <ul v-if="open" class="w-full overflow-hidden rounded-card border border-border bg-surface" data-testid="settled-list">
      <li
        v-for="change in changes"
        :key="change.id"
        class="grid min-h-9 grid-cols-[130px_minmax(0,1fr)_90px_96px_76px] items-center gap-3.5 border-b border-border px-4 py-1 text-small text-text-muted last:border-b-0"
        :data-testid="`settled-${change.id}`"
      >
        <span>{{ verbOf(change) }}</span>
        <span class="flex min-w-0 items-center gap-2">
          <span class="truncate text-text">{{ change.title }}</span>
          <TaskCodeChip v-for="code in change.sourceTaskCodes" :key="code" :code="code" />
        </span>
        <span
          class="justify-self-start rounded-full px-2 py-0.5 text-caption font-semibold"
          :class="change.state === 'ACCEPTED' ? 'bg-safe-soft text-safe' : 'bg-surface-hover text-text-muted'"
          data-testid="settled-state"
        >
          {{ change.state === 'ACCEPTED' ? 'Accepted' : 'Rejected' }}
        </span>
        <span class="text-text-subtle">{{ change.decidedAt ? relativeTime(change.decidedAt) : '' }}</span>
        <span>
          <AppButton v-if="change.restorableVersionId" size="sm" :disabled="busy" data-testid="settled-restore" @click="emit('restore', change)">
            Restore
          </AppButton>
        </span>
      </li>
    </ul>
  </section>
</template>
