<script setup lang="ts">
import { computed } from 'vue'
import SubNav, { type SubNavItem } from '@/components/ui/SubNav.vue'
import KnowledgeChanges from '@/features/knowledge/components/KnowledgeChanges.vue'
import RestructureRuns from '@/features/knowledge/components/RestructureRuns.vue'
import { knowledgePath } from '@/features/knowledge/lib/knowledge-address'
import { trialCountOf } from '@/features/knowledge/lib/restructure-runs'
import type { DiscussionAccess } from '@/features/knowledge/lib/page-discussion'
import { useKnowledgeChangesStore } from '@/features/knowledge/store/changes.store'
import { useKnowledgeRunsStore } from '@/features/knowledge/store/runs.store'
import type { CurrentKnowledge } from '@/features/knowledge/lib/change-detail'
import type { PageDiscussionTarget } from '@/features/claude/model/terminal'
import type { KnowledgeChangeId, KnowledgeRunId, ProjectId } from '@/model/branded'

type ChangesTab = 'waiting' | 'restructures'

/** The project's changes under one title: the ones that wait for a decision, and the restructures applied to try. */
const props = defineProps<{
  projectId: ProjectId
  tab: ChangesTab
  openId: KnowledgeChangeId | null
  runId: KnowledgeRunId | null
  current: CurrentKnowledge
  discussion: DiscussionAccess
}>()

const emit = defineEmits<{ applied: []; discuss: [target: PageDiscussionTarget]; showDiscussion: [] }>()

const changesStore = useKnowledgeChangesStore()
const runsStore = useKnowledgeRunsStore()

const runs = computed(() => runsStore.runsFor(props.projectId))
const onTrial = computed(() => trialCountOf(runs.value))
const items = computed<readonly SubNavItem<ChangesTab>[]>(() => [
  {
    id: 'waiting',
    label: 'Waiting',
    count: changesStore.pendingCountOf(props.projectId),
    to: knowledgePath(props.projectId, { view: 'changes', changeId: null })
  },
  {
    id: 'restructures',
    label: 'Restructures',
    count: runs.value.length,
    to: knowledgePath(props.projectId, { view: 'restructures', runId: null })
  }
])
const active = computed<ChangesTab>({ get: () => props.tab, set: () => undefined })
</script>

<template>
  <section class="flex h-full min-h-0 flex-col gap-2" aria-label="Changes" data-testid="changes-pane">
    <header class="flex min-h-9 shrink-0 items-center gap-3">
      <h2 class="text-heading font-medium text-text">Changes</h2>
    </header>
    <div class="flex shrink-0 items-center gap-3">
      <SubNav v-model="active" :items="items" label="Changes" class="flex-1" />
      <span v-if="onTrial" class="rounded-full bg-session/15 px-2 py-0.5 text-caption font-semibold text-session-strong" data-testid="changes-on-trial">
        {{ onTrial }} on trial
      </span>
    </div>
    <div class="min-h-0 flex-1">
      <Transition name="route-pane" @leave="(_element, done) => done()">
        <KnowledgeChanges
          v-if="tab === 'waiting'"
          :project-id="projectId"
          :open-id="openId"
          :current="current"
          :discussion="discussion"
          @applied="emit('applied')"
          @discuss="emit('discuss', $event)"
          @show-discussion="emit('showDiscussion')"
        />
        <RestructureRuns v-else :project-id="projectId" :run-id="runId" :current="current" @applied="emit('applied')" />
      </Transition>
    </div>
  </section>
</template>
