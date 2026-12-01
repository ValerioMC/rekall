<script setup lang="ts">
import { computed, ref } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import RunChangeRow from '@/features/knowledge/components/RunChangeRow.vue'
import RunStatusPill from '@/features/knowledge/components/RunStatusPill.vue'
import { relativeTime } from '@/common/format/relative-time'
import { countByStatus, type RestructureRun, type RunChange } from '@/features/knowledge/lib/restructure-runs'
import type { CurrentKnowledge } from '@/features/knowledge/lib/change-detail'
import type { ChangeStatus } from '@/features/knowledge/model/change'
import type { KnowledgeChangeId } from '@/model/branded'

/** One restructure: its changes to look through, and the moves that keep, revert or apply them, all at once or one by one. */
const props = defineProps<{
  run: RestructureRun
  current: CurrentKnowledge
  busy: boolean
  refusal: string | null
}>()

const emit = defineEmits<{
  applyAll: []
  rejectAll: []
  keepAll: []
  revertAll: []
  reapplyAll: []
  apply: [change: RunChange]
  reject: [change: RunChange]
  keep: [change: RunChange]
  revert: [change: RunChange]
  reapply: [change: RunChange]
}>()

const TALLY: readonly (readonly [ChangeStatus, string])[] = [
  ['ON_TRIAL', 'on trial'],
  ['KEPT', 'kept'],
  ['REVERTED', 'reverted'],
  ['REJECTED', 'rejected'],
  ['WAITING', 'waiting']
]

const openId = ref<KnowledgeChangeId | null>(null)
const asking = ref<KnowledgeChangeId | 'all' | null>(null)

const waiting = computed(() => countByStatus(props.run.changes, 'WAITING'))
const onTrial = computed(() => countByStatus(props.run.changes, 'ON_TRIAL'))
const applied = computed(() => countByStatus(props.run.changes, 'ON_TRIAL', 'KEPT'))
const reverted = computed(() => countByStatus(props.run.changes, 'REVERTED'))
const tally = computed(() =>
  TALLY.map(([status, word]) => ({ count: countByStatus(props.run.changes, status), word })).filter((part) => part.count > 0)
)
const editedTitles = computed(() => props.run.changes.filter((change) => change.trial?.editedSince).map((change) => change.title))

function titlesAlsoReverted(change: RunChange): string[] {
  const alsoIds = change.trial?.alsoReverts ?? []
  return props.run.changes.filter((other) => alsoIds.includes(other.id)).map((other) => other.title)
}

function toggle(id: KnowledgeChangeId): void {
  openId.value = openId.value === id ? null : id
}

function confirmRevert(change: RunChange): void {
  asking.value = null
  emit('revert', change)
}

function confirmRevertAll(): void {
  asking.value = null
  emit('revertAll')
}
</script>

<template>
  <div class="@container flex min-w-0 flex-col gap-3" :data-testid="`run-${run.id}`">
    <header class="flex flex-wrap items-start gap-4">
      <div class="min-w-0 flex-1 basis-80">
        <h2 class="text-heading font-medium text-text">Restructure of {{ relativeTime(run.proposedAt) }}</h2>
        <div class="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-small text-text-subtle">
          <RunStatusPill :status="run.status" />
          <span>{{ run.changes.length }} changes</span>
          <span v-if="run.appliedAt">applied {{ relativeTime(run.appliedAt) }}</span>
          <span v-if="tally.length > 1" data-testid="run-tally">{{ tally.map((part) => `${part.count} ${part.word}`).join(' · ') }}</span>
        </div>
      </div>
      <div v-if="run.isLatest && asking !== 'all'" class="flex items-center gap-2">
        <template v-if="waiting">
          <AppButton variant="ghost" :disabled="busy" data-testid="run-reject-all" @click="emit('rejectAll')">Reject all {{ waiting }}</AppButton>
          <AppButton variant="primary" :disabled="busy" data-testid="run-apply-all" @click="emit('applyAll')">Apply all {{ waiting }}</AppButton>
        </template>
        <template v-else>
          <AppButton v-if="applied" :variant="onTrial ? 'ghost' : 'secondary'" :disabled="busy" data-testid="run-revert-all" @click="asking = 'all'">
            Revert{{ applied > 1 ? ` all ${applied}` : '' }}
          </AppButton>
          <AppButton v-if="onTrial" variant="primary" :disabled="busy" data-testid="run-keep-all" @click="emit('keepAll')">Keep all {{ onTrial }}</AppButton>
          <AppButton v-if="!applied && reverted" :disabled="busy" data-testid="run-reapply-all" @click="emit('reapplyAll')">Apply all {{ reverted }} again</AppButton>
        </template>
      </div>
    </header>

    <div
      v-if="asking === 'all'"
      class="flex items-center gap-2.5 rounded-card border border-border bg-danger-soft px-4 py-2.5 text-small text-text"
      role="alertdialog"
      aria-label="Revert the restructure"
      data-testid="run-ask-all"
      @keydown.esc.stop.prevent="asking = null"
    >
      <p class="min-w-0 flex-1">
        Revert {{ applied === 1 ? 'the change' : `all ${applied} changes` }} still applied? The pages go back to how they were before the restructure.
        <template v-if="editedTitles.length">Your edit to <b>{{ editedTitles.join(', ') }}</b> is replaced.</template>
        What each page says now stays in its History, so nothing is lost.
      </p>
      <AppButton size="sm" variant="ghost" data-testid="run-ask-cancel" @click="asking = null">Cancel</AppButton>
      <AppButton size="sm" variant="danger" :disabled="busy" data-testid="run-ask-confirm" @click="confirmRevertAll">Revert {{ applied }}</AppButton>
    </div>

    <p v-if="refusal" class="rounded-card border border-warn/35 bg-warn-soft px-3.5 py-2 text-small text-text" role="alert" data-testid="run-refusal">{{ refusal }}</p>

    <p v-if="onTrial && run.isLatest" class="flex items-start gap-2.5 rounded-card border border-session/35 bg-session/10 px-3.5 py-2.5 text-small text-text-muted" data-testid="run-trial-note">
      <span class="text-text">
        <b class="font-semibold">{{ onTrial === run.changes.length ? 'Applied, not final.' : `${onTrial} still on trial.` }}</b>
      </span>
      Look through the pages it changed, then keep what reads well and revert the rest. Reverting puts back the text from before.
    </p>
    <p v-else-if="!run.isLatest" class="rounded-card border border-border bg-surface px-3.5 py-2.5 text-small text-text-muted" data-testid="run-older-note">
      Only the latest restructure can be reverted here. Each page's History goes back further.
    </p>

    <div class="flex flex-col gap-2">
      <RunChangeRow
        v-for="change in run.changes"
        :key="change.id"
        :change="change"
        :open="openId === change.id"
        :current="current"
        :busy="busy"
        :decidable="run.isLatest"
        :asking="asking === change.id"
        :also-reverts="titlesAlsoReverted(change)"
        @open="toggle(change.id)"
        @apply="change.status === 'WAITING' ? emit('apply', change) : emit('reapply', change)"
        @reject="emit('reject', change)"
        @keep="emit('keep', change)"
        @revert="asking = change.id"
        @confirm-revert="confirmRevert(change)"
        @cancel="asking = null"
      />
    </div>
  </div>
</template>
