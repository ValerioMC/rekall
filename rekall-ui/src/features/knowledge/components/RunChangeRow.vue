<script setup lang="ts">
import { computed } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import ChangeDetailView from '@/features/knowledge/components/ChangeDetailView.vue'
import KnowledgeGlyph from '@/features/knowledge/components/KnowledgeGlyph.vue'
import RunStatusPill from '@/features/knowledge/components/RunStatusPill.vue'
import { detailOf, type CurrentKnowledge } from '@/features/knowledge/lib/change-detail'
import { verbOf } from '@/features/knowledge/lib/change-words'
import type { RunChange } from '@/features/knowledge/lib/restructure-runs'

/** One change of a restructure: what it does, where it stands, and what a person can do with it. A change that goes back with others asks first. */
const props = defineProps<{
  change: RunChange
  open: boolean
  current: CurrentKnowledge
  busy: boolean
  /** Only the latest restructure can be reverted. */
  decidable: boolean
  asking: boolean
  /** The titles of the changes that go back with this one. */
  alsoReverts: readonly string[]
}>()

const emit = defineEmits<{
  open: []
  apply: []
  reject: []
  keep: []
  revert: []
  confirmRevert: []
  cancel: []
}>()

const applied = computed(() => props.change.status === 'ON_TRIAL' || props.change.status === 'KEPT')
const detail = computed(() => (props.open ? detailOf(props.change, props.current, applied.value || props.change.status === 'REVERTED') : null))
const refusal = computed(() => props.change.trial?.refusal ?? null)
const edited = computed(() => props.change.trial?.editedSince === true)
const asksFirst = computed(() => props.alsoReverts.length > 0 || edited.value)

function revert(): void {
  if (asksFirst.value) emit('revert')
  else emit('confirmRevert')
}
</script>

<template>
  <article
    class="rounded-card border"
    :class="open ? 'border-border-strong bg-surface-raised shadow-[var(--shadow-raised)]' : 'border-border bg-surface'"
    :data-testid="`run-change-${change.id}`"
  >
    <div class="grid grid-cols-[136px_minmax(0,1fr)_auto] items-start gap-3.5 px-4 py-3">
      <span class="inline-flex items-center gap-1.5 pt-0.5 text-small text-text-muted">
        <KnowledgeGlyph :shape="change.subject" class="size-3.5" />
        {{ verbOf(change) }}
      </span>
      <div class="min-w-0">
        <h3>
          <button
            type="button"
            class="focus-ring block max-w-full cursor-pointer truncate rounded-key text-left text-title font-semibold"
            :class="change.status === 'REVERTED' || change.status === 'REJECTED' ? 'text-text-muted' : 'text-text'"
            :aria-expanded="open"
            data-testid="run-change-title"
            @click="emit('open')"
          >
            {{ change.title }}
          </button>
        </h3>
        <div class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-small text-text-muted">
          <RunStatusPill :status="change.status" />
          <span v-if="edited" class="rounded-full bg-warn-soft px-2 py-0.5 text-caption font-semibold text-warn" data-testid="run-change-edited">Edited since</span>
          <span v-if="change.stale" class="rounded-full bg-warn-soft px-2 py-0.5 text-caption font-semibold text-warn">Out of date</span>
          <span v-if="decidable && alsoReverts.length" class="text-text-subtle" data-testid="run-change-together">
            Reverting it also reverts {{ alsoReverts.join(' and ') }}
          </span>
        </div>
        <p v-if="!open" class="mt-1 truncate text-small text-text-muted">{{ change.reason }}</p>
      </div>
      <div class="flex items-center gap-2">
        <AppButton variant="ghost" data-testid="run-change-compare" @click="emit('open')">{{ open ? 'Close' : 'Compare' }}</AppButton>
        <template v-if="decidable">
          <template v-if="change.status === 'WAITING'">
            <AppButton variant="ghost" :disabled="busy" data-testid="run-change-reject" @click="emit('reject')">Reject</AppButton>
            <AppButton :disabled="busy || change.stale" data-testid="run-change-apply" @click="emit('apply')">Apply</AppButton>
          </template>
          <template v-else-if="applied">
            <AppButton variant="ghost" :disabled="busy || refusal !== null" :title="refusal ?? undefined" data-testid="run-change-revert" @click="revert">Revert</AppButton>
            <AppButton v-if="change.status === 'ON_TRIAL'" :disabled="busy" data-testid="run-change-keep" @click="emit('keep')">Keep</AppButton>
          </template>
          <AppButton v-else-if="change.status === 'REVERTED'" :disabled="busy || refusal !== null" :title="refusal ?? undefined" data-testid="run-change-reapply" @click="emit('apply')">
            Apply again
          </AppButton>
        </template>
      </div>
    </div>

    <div
      v-if="asking"
      class="flex items-center gap-2.5 rounded-b-card border-t border-border bg-danger-soft px-4 py-2.5 text-small text-text"
      role="alertdialog"
      aria-label="Revert"
      data-testid="run-change-ask"
      @keydown.esc.stop.prevent="emit('cancel')"
    >
      <p class="min-w-0 flex-1">
        <template v-if="alsoReverts.length">
          Reverting <b>{{ change.title }}</b> also reverts <b>{{ alsoReverts.join(' and ') }}</b>, which were written on top of it.
        </template>
        <template v-else>Revert <b>{{ change.title }}</b>?</template>
        <template v-if="edited"> You edited it since, and that edit is replaced.</template>
        What it says now stays in its History.
      </p>
      <AppButton size="sm" variant="ghost" data-testid="run-change-cancel" @click="emit('cancel')">Cancel</AppButton>
      <AppButton size="sm" variant="danger" :disabled="busy" data-testid="run-change-confirm" @click="emit('confirmRevert')">
        Revert {{ alsoReverts.length + 1 === 1 ? 'this change' : `${alsoReverts.length + 1} changes` }}
      </AppButton>
    </div>
    <p v-if="refusal && open" class="px-4 pb-3 text-small text-warn" data-testid="run-change-refusal">{{ refusal }}</p>

    <div v-if="detail" class="flex flex-col gap-3 px-4 pb-4 @[920px]:pl-[166px]">
      <p class="max-w-[75ch] text-body text-text">{{ change.reason }}</p>
      <ChangeDetailView :detail="detail" />
    </div>
  </article>
</template>
