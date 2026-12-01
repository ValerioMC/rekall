<script setup lang="ts">
import { RouterLink } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import KnowledgeGlyph from '@/features/knowledge/components/KnowledgeGlyph.vue'
import { relativeTime } from '@/common/format/relative-time'
import type { RunChange } from '@/features/knowledge/lib/restructure-runs'

/** Says on a page that a restructure wrote it, and while it is on trial lets it be kept or reverted from there. */
defineProps<{ change: RunChange; to: string; busy: boolean }>()

const emit = defineEmits<{ keep: []; revert: [] }>()
</script>

<template>
  <div class="flex items-center gap-2.5 border-t border-border bg-session/10 px-5 py-2 text-small text-text" data-testid="run-notice">
    <KnowledgeGlyph shape="CHANGES" class="size-3.5 text-session-strong" />
    <p class="min-w-0 flex-1">
      The restructure of {{ relativeTime(change.decidedAt ?? change.updatedAt) }} {{ change.subject === 'PAGE' ? 'rewrote this page' : 'changed it' }}, {{ change.status === 'ON_TRIAL' ? 'still on trial' : 'and you kept it' }}.
      <template v-if="change.trial?.editedSince"> You edited it since.</template>
    </p>
    <RouterLink v-slot="{ href, navigate }" :to="to" custom>
      <a :href="href" class="focus-ring inline-flex h-7 shrink-0 items-center rounded-control px-3 text-caption font-medium text-text-muted hover:text-text" data-testid="run-notice-see" @click="navigate">
        See the change
      </a>
    </RouterLink>
    <AppButton v-if="change.status === 'ON_TRIAL'" size="sm" :disabled="busy" data-testid="run-notice-keep" @click="emit('keep')">Keep</AppButton>
    <AppButton size="sm" :disabled="busy || change.trial?.refusal != null" data-testid="run-notice-revert" @click="emit('revert')">Revert</AppButton>
  </div>
</template>
