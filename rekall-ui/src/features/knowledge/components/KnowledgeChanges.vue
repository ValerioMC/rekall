<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import AppEmptyState from '@/components/ui/AppEmptyState.vue'
import ChangeCard from '@/features/knowledge/components/ChangeCard.vue'
import RunGroupCard from '@/features/knowledge/components/RunGroupCard.vue'
import SettledChanges from '@/features/knowledge/components/SettledChanges.vue'
import { useChangeDecisions } from '@/features/knowledge/composables/useChangeDecisions'
import { useKnowledgeChangeList } from '@/features/knowledge/composables/useKnowledgeChangeList'
import { useRunDecisions } from '@/features/knowledge/composables/useRunDecisions'
import { knowledgePath } from '@/features/knowledge/lib/knowledge-address'
import { changeTargetOf, isDiscussable, type DiscussionAccess } from '@/features/knowledge/lib/page-discussion'
import { sameDiscussion } from '@/features/claude/lib/page-discussion'
import { countByStatus } from '@/features/knowledge/lib/restructure-runs'
import { useKnowledgeRunsStore } from '@/features/knowledge/store/runs.store'
import type { CurrentKnowledge } from '@/features/knowledge/lib/change-detail'
import type { PageDiscussionTarget } from '@/features/claude/model/terminal'
import type { PendingChange } from '@/features/knowledge/model/change'
import type { KnowledgeChangeId, ProjectId } from '@/model/branded'

/** A project's waiting changes, one of them open to be read and decided, over the ones already settled. */
const props = defineProps<{
  projectId: ProjectId
  openId: KnowledgeChangeId | null
  current: CurrentKnowledge
  discussion: DiscussionAccess
}>()

const emit = defineEmits<{ applied: []; discuss: [target: PageDiscussionTarget]; showDiscussion: [] }>()

const router = useRouter()
const { changes, loadFailed, load } = useKnowledgeChangeList(() => props.projectId)
const { deciding, refusal, accept, reject, acceptAll, rejectAll, restore } = useChangeDecisions(
  () => props.projectId,
  () => emit('applied')
)
const runsStore = useKnowledgeRunsStore()
const runDecisions = useRunDecisions(() => props.projectId, () => emit('applied'))
const confirmingRejectAll = ref(false)
const keepKey = ref<InstanceType<typeof AppButton> | null>(null)

const pending = computed(() => changes.value?.pending ?? [])
const alone = computed(() => pending.value.filter((change) => !change.runId))
const waitingRuns = computed(() => runsStore.runsFor(props.projectId).filter((run) => countByStatus(run.changes, 'WAITING') > 0))
const settled = computed(() => changes.value?.settled ?? [])
const opened = computed(() => alone.value.find((change) => change.id === props.openId) ?? alone.value[0] ?? null)

function discussionOf(change: PendingChange): { live: boolean; refusal: string | null; launching: boolean } | null {
  if (opened.value?.id !== change.id || !isDiscussable(change) || change.stale) return null
  const live = sameDiscussion(props.discussion.live, changeTargetOf(change))
  return { live, refusal: props.discussion.refusal, launching: props.discussion.launching }
}

function discuss(change: PendingChange): void {
  if (discussionOf(change)?.live) emit('showDiscussion')
  else emit('discuss', changeTargetOf(change))
}

function show(changeId: KnowledgeChangeId): void {
  void router.replace(knowledgePath(props.projectId, { view: 'changes', changeId }))
}

async function askToRejectAll(): Promise<void> {
  confirmingRejectAll.value = true
  await nextTick()
  ;(keepKey.value?.$el as HTMLElement | undefined)?.focus()
}

async function confirmRejectAll(): Promise<void> {
  confirmingRejectAll.value = false
  await rejectAll(pending.value.length)
}

watch(
  () => props.projectId,
  () => {
    confirmingRejectAll.value = false
    refusal.value = null
  }
)
</script>

<template>
  <section class="@container flex h-full min-h-0 flex-col gap-2 overflow-y-auto pb-6 pr-1" aria-label="Waiting changes" data-testid="knowledge-changes">
    <header class="flex min-h-9 shrink-0 flex-wrap items-center gap-x-3 gap-y-2">
      <span v-if="pending.length" class="text-small text-text-subtle" data-testid="changes-count">
        {{ pending.length }} waiting, nothing changes until you accept
      </span>
      <span class="flex-1" />
      <div
        v-if="pending.length && confirmingRejectAll"
        class="flex items-center gap-2"
        role="alertdialog"
        aria-label="Reject all changes"
        @keydown.esc.stop.prevent="confirmingRejectAll = false"
      >
        <span class="text-small text-text">Reject all {{ pending.length }} changes?</span>
        <AppButton ref="keepKey" size="sm" variant="ghost" data-testid="reject-all-keep" @click="confirmingRejectAll = false">Keep them</AppButton>
        <AppButton size="sm" variant="danger" data-testid="reject-all-confirm" @click="confirmRejectAll">Reject {{ pending.length }}</AppButton>
      </div>
      <template v-else-if="pending.length">
        <AppButton size="sm" variant="ghost" :disabled="deciding" data-testid="reject-all" @click="askToRejectAll">Reject all {{ pending.length }}</AppButton>
        <AppButton size="sm" :disabled="deciding" data-testid="accept-all" @click="acceptAll(pending.length)">Accept all {{ pending.length }}</AppButton>
      </template>
    </header>

    <Transition name="disclosure" @leave="(_element, done) => done()">
      <div
        v-if="refusal"
        class="flex shrink-0 items-center gap-3 rounded-card border border-warn/35 bg-warn-soft px-3.5 py-2 text-small text-text"
        role="alert"
        data-testid="change-refusal"
      >
        <span class="min-w-0 flex-1">{{ refusal.text }}</span>
        <AppButton v-if="refusal.changeId" size="sm" data-testid="refusal-show" @click="show(refusal.changeId)">Show it</AppButton>
      </div>
    </Transition>

    <Transition name="disclosure" @leave="(_element, done) => done()">
      <div
        v-if="runDecisions.refusal.value"
        class="shrink-0 rounded-card border border-warn/35 bg-warn-soft px-3.5 py-2 text-small text-text"
        role="alert"
        data-testid="run-group-refusal"
      >
        {{ runDecisions.refusal.value }}
      </div>
    </Transition>

    <Transition name="route-pane" @leave="(_element, done) => done()">
      <AppEmptyState v-if="loadFailed" title="Waiting changes did not load" description="Check that Rekall is running, then try again.">
        <AppButton size="sm" @click="load">Retry</AppButton>
      </AppEmptyState>
      <div v-else-if="!changes" class="skeleton h-40 shrink-0 rounded-card" aria-hidden="true" />
    </Transition>
    <template v-if="changes">
      <RunGroupCard
        v-for="restructure in waitingRuns"
        :key="restructure.id"
        class="shrink-0"
        :run="restructure"
        :to="knowledgePath(projectId, { view: 'restructures', runId: restructure.id })"
        :busy="deciding || runDecisions.deciding.value"
        @apply="runDecisions.moveRun(restructure.id, 'apply')"
      />
      <ChangeCard
        v-for="change in alone"
        :key="change.id"
        class="shrink-0"
        :change="change"
        :open="opened?.id === change.id"
        :current="current"
        :busy="deciding"
        :discussion="discussionOf(change)"
        @open="show(change.id)"
        @show="show"
        @accept="accept(change)"
        @reject="reject(change)"
        @discuss="discuss(change)"
      />
      <Transition name="route-pane" @leave="(_element, done) => done()">
        <p
          v-if="!pending.length"
          class="shrink-0 rounded-card border border-border bg-surface px-5 py-10 text-center text-body text-text-muted"
          data-testid="changes-empty"
        >
          Nothing waits. Sessions propose changes when they finish a task, when you scan or restructure, and from <b class="text-text">Add to knowledge</b>.
        </p>
      </Transition>
      <SettledChanges v-if="settled.length" class="mt-2 shrink-0" :changes="settled" :busy="deciding" @restore="restore" />
    </template>
  </section>
</template>
