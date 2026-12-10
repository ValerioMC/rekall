<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import AppEmptyState from '@/components/ui/AppEmptyState.vue'
import RunDetail from '@/features/knowledge/components/RunDetail.vue'
import RunStatusPill from '@/features/knowledge/components/RunStatusPill.vue'
import ProjectPaneFrame from '@/features/project/components/ProjectPaneFrame.vue'
import { relativeTime } from '@/common/format/relative-time'
import { useChangeDecisions } from '@/features/knowledge/composables/useChangeDecisions'
import { useKnowledgeChangeList } from '@/features/knowledge/composables/useKnowledgeChangeList'
import { useRunDecisions } from '@/features/knowledge/composables/useRunDecisions'
import { knowledgePath } from '@/features/knowledge/lib/knowledge-address'
import { useKnowledgeRunsStore } from '@/features/knowledge/store/runs.store'
import type { CurrentKnowledge } from '@/features/knowledge/lib/change-detail'
import type { KnowledgeRunId, ProjectId } from '@/model/branded'

/** A project's restructures: the one picked, with its changes to keep, revert or apply, beside the list of the others. */
const props = defineProps<{ projectId: ProjectId; runId: KnowledgeRunId | null; current: CurrentKnowledge }>()

const emit = defineEmits<{ applied: [] }>()

const runsStore = useKnowledgeRunsStore()
const { changes, loadFailed, load } = useKnowledgeChangeList(() => props.projectId)
const runDecisions = useRunDecisions(() => props.projectId, () => emit('applied'))
const changeDecisions = useChangeDecisions(() => props.projectId, () => emit('applied'))

const runs = computed(() => runsStore.runsFor(props.projectId))
const picked = computed(() => runs.value.find((candidate) => candidate.id === props.runId) ?? runs.value[0] ?? null)
const busy = computed(() => runDecisions.deciding.value || changeDecisions.deciding.value)
const refusal = computed(() => runDecisions.refusal.value ?? changeDecisions.refusal.value?.text ?? null)
</script>

<template>
  <ProjectPaneFrame label="Restructures" testid="restructures" flush>
    <Transition name="route-pane" @leave="(_element, done) => done()">
      <div v-if="picked" class="@container flex min-h-full flex-col">
        <div class="grid grow grid-cols-1 content-start @[920px]:grid-cols-[252px_minmax(0,1fr)] @[920px]:content-stretch">
          <ol class="flex flex-col gap-px border-b border-border p-3 @[920px]:border-b-0 @[920px]:border-r" aria-label="Restructures">
            <li v-for="run in runs" :key="run.id">
              <RouterLink
                :to="knowledgePath(projectId, { view: 'restructures', runId: run.id })"
                class="focus-ring flex w-full items-center gap-2 rounded-control border px-2.5 py-2 text-left"
                :class="run.id === picked.id ? 'border-border-strong bg-surface-raised' : 'border-transparent hover:bg-surface-raised'"
                :aria-current="run.id === picked.id ? 'true' : undefined"
                :data-testid="`run-link-${run.id}`"
              >
                <span class="min-w-0 flex-1">
                  <span class="block text-body font-medium text-text">Restructure of {{ relativeTime(run.proposedAt) }}</span>
                  <span class="block text-caption text-text-subtle">{{ run.changes.length }} changes{{ run.appliedAt ? `, applied ${relativeTime(run.appliedAt)}` : '' }}</span>
                </span>
                <RunStatusPill :status="run.status" />
              </RouterLink>
            </li>
          </ol>
          <div class="min-w-0 px-5 pb-8 pt-4">
            <Transition name="route-pane" @leave="(_element, done) => done()">
              <RunDetail
                :key="picked.id"
                :run="picked"
                :current="current"
                :busy="busy"
                :refusal="refusal"
                @apply-all="runDecisions.moveRun(picked.id, 'apply')"
                @reject-all="runDecisions.moveRun(picked.id, 'reject')"
                @keep-all="runDecisions.moveRun(picked.id, 'keep')"
                @revert-all="runDecisions.moveRun(picked.id, 'revert')"
                @reapply-all="runDecisions.moveRun(picked.id, 'reapply')"
                @apply="changeDecisions.accept($event)"
                @reject="changeDecisions.reject($event)"
                @keep="runDecisions.moveChange($event, 'keep')"
                @revert="runDecisions.moveChange($event, 'revert')"
                @reapply="runDecisions.moveChange($event, 'reapply')"
              />
            </Transition>
          </div>
        </div>
      </div>
      <AppEmptyState v-else-if="loadFailed" class="m-5" title="Restructures did not load" description="Check that Rekall is running, then try again.">
        <AppButton size="sm" @click="load">Retry</AppButton>
      </AppEmptyState>
      <p v-else-if="changes" class="px-5 py-10 text-center text-body text-text-muted" data-testid="restructures-empty">
        No restructure yet. A session proposes merges, moves, removals and rewrites of implementation clutter into functional principles and behaviour when you press Restructure, and what you apply stays here to keep or revert.
      </p>
      <div v-else class="skeleton m-5 h-40 rounded-card" aria-hidden="true" />
    </Transition>
  </ProjectPaneFrame>
</template>
