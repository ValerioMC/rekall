<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { RouterLink } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import { relativeTime } from '@/common/format/relative-time'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { useNarrowerThan } from '@/composables/useNarrowerThan'
import KnowledgeGlyph from '@/features/knowledge/components/KnowledgeGlyph.vue'
import TaskCodeChip from '@/features/knowledge/components/TaskCodeChip.vue'
import { useKnowledgeStream } from '@/features/knowledge/composables/useKnowledgeStream'
import { verbOf } from '@/features/knowledge/lib/change-words'
import { buildKnowledgeReviewGroup, filterKnowledgeReviewGroups } from '@/features/knowledge/lib/review-groups'
import { useKnowledgeChangesStore } from '@/features/knowledge/store/changes.store'
import { useProjectComponentStream } from '@/features/project/composables/useProjectComponentStream'
import { useProjectSectionStream } from '@/features/project/composables/useProjectSectionStream'
import ReviewEmpty from '@/features/review/components/ReviewEmpty.vue'
import type { ProjectId } from '@/model/branded'
import { useConsoleStore } from '@/stores/console.store'

/**
 * Knowledge tab of Review (`/review/knowledge`): filterable project cards listing pending knowledge
 * changes across projects, with amber reserved for the first visible project's primary action.
 */
const store = useKnowledgeChangesStore()
const consoleStore = useConsoleStore()
const { reviewQueue, projects } = storeToRefs(consoleStore)
const { run } = useAsyncAction()

const paneRoot = ref<HTMLElement | null>(null)
const narrow = useNarrowerThan(paneRoot, 48)
const filter = ref('')
const loading = ref(!store.countsLoaded)

const projectById = computed(() => new Map(projects.value.map((project) => [project.id, project])))
const groups = computed(() =>
  store.waitingProjects.map((projectId) =>
    buildKnowledgeReviewGroup(
      projectId,
      projectById.value.get(projectId),
      store.pendingCountOf(projectId),
      store.changesOf(projectId)?.pending ?? []
    )
  )
)
const visibleGroups = computed(() => filterKnowledgeReviewGroups(groups.value, filter.value))
const totalCount = computed(() => groups.value.reduce((sum, group) => sum + group.count, 0))
const visibleCount = computed(() => visibleGroups.value.reduce((sum, group) => sum + group.count, 0))

function refreshProject(projectId: ProjectId): void {
  void run(async () => {
    await Promise.all([store.loadCounts(), store.refresh(projectId)])
  })
}

useKnowledgeStream(refreshProject)
useProjectSectionStream((event) => refreshProject(event.projectId))
useProjectComponentStream((event) => refreshProject(event.projectId))

watch(
  () => store.waitingProjects.join(),
  () => {
    if (!store.waitingProjects.length) return
    void run(() => Promise.all(store.waitingProjects.map((projectId) => store.load(projectId))))
  },
  { immediate: true }
)

onMounted(() => {
  void run(async () => {
    try {
      await store.loadCounts()
    } finally {
      loading.value = false
    }
  })
})
</script>

<template>
  <div ref="paneRoot" class="flex min-h-0 flex-1 flex-col" data-testid="review-knowledge-pane">
    <div v-if="loading" class="flex flex-col gap-3 py-3" aria-hidden="true" data-testid="review-knowledge-loading">
      <div class="skeleton h-8 w-80 max-w-full rounded-control" />
      <div class="skeleton h-28 w-full rounded-card" />
    </div>

    <ReviewEmpty v-else-if="!groups.length && !reviewQueue.length" />

    <div v-else-if="!groups.length" class="grid min-h-0 flex-1 place-items-center px-6 py-10 text-center" data-testid="review-knowledge-empty">
      <div class="flex max-w-md flex-col items-center gap-3.5">
        <p class="text-title font-semibold text-text">No knowledge changes wait for you.</p>
        <p class="text-body text-text-muted">
          {{ reviewQueue.length }} task {{ reviewQueue.length === 1 ? 'claim' : 'claims' }} still wait in Claims.
        </p>
        <RouterLink
          to="/review"
          class="focus-ring key-gold inline-flex h-8 items-center rounded-control px-3.5 text-body font-semibold"
          data-testid="review-jump-claims"
        >
          Review {{ reviewQueue.length }} {{ reviewQueue.length === 1 ? 'claim' : 'claims' }}
        </RouterLink>
      </div>
    </div>

    <template v-else>
      <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 py-3">
        <div class="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
          <input
            v-model="filter"
            aria-label="Filter knowledge changes by company, project, task or change"
            type="search"
            placeholder="Filter by company, project, task or change"
            class="focus-ring h-8 w-80 max-w-full rounded-control border border-border-field bg-canvas px-2.5 text-small text-text placeholder:text-text-subtle hover:border-border-strong"
            data-testid="review-knowledge-filter"
          />
          <span class="text-caption tabular-nums text-text-muted" data-testid="review-knowledge-summary">
            <template v-if="filter.trim()">
              {{ visibleCount }} matching across {{ visibleGroups.length }} {{ visibleGroups.length === 1 ? 'project' : 'projects' }} · {{ totalCount }} waiting total
            </template>
            <template v-else>
              {{ totalCount }} waiting across {{ groups.length }} {{ groups.length === 1 ? 'project' : 'projects' }}
            </template>
          </span>
        </div>
      </div>

      <div v-if="!visibleGroups.length" class="flex flex-col items-center gap-3 py-12 text-center text-body text-text-muted" data-testid="review-knowledge-no-results">
        <p>No knowledge changes match your filter.</p>
        <AppButton size="sm" variant="quiet" data-testid="review-knowledge-clear-filter" @click="filter = ''">Clear filter</AppButton>
      </div>

      <section v-else class="flex flex-col gap-3" aria-label="Projects with waiting knowledge changes" data-testid="review-knowledge">
        <article
          v-for="(group, index) in visibleGroups"
          :key="group.projectId"
          class="overflow-hidden rounded-card border bg-surface"
          :class="index === 0 ? 'border-border-strong' : 'border-border'"
          :data-testid="`review-knowledge-${group.projectId}`"
        >
          <div class="flex flex-wrap items-start gap-x-3.5 gap-y-3 px-4 py-3.5">
            <KnowledgeGlyph shape="BOOK" class="mt-0.5 size-4.5 text-text-muted" />
            <div class="min-w-60 flex-1">
              <div class="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                <span class="text-title font-semibold text-text">{{ group.projectTitle }}</span>
                <span v-if="group.companyName" class="text-small text-text-subtle">· {{ group.companyName }}</span>
                <span class="text-body tabular-nums text-text-muted">· {{ group.count }} {{ group.count === 1 ? 'change' : 'changes' }} waiting</span>
              </div>
              <div
                v-if="group.restructureCount || group.staleCount || group.sourceTaskCodes.length"
                class="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-small text-text-subtle"
              >
                <span
                  v-if="group.restructureCount"
                  class="inline-flex items-center gap-1.5 rounded-full border border-session/30 bg-session/12 px-2 py-0.5 text-caption font-medium text-session-strong"
                  data-testid="review-knowledge-restructure"
                >
                  <KnowledgeGlyph shape="CHANGES" class="size-3" />
                  Restructure · {{ group.restructureCount }} {{ group.restructureCount === 1 ? 'change' : 'changes' }}
                </span>
                <span
                  v-if="group.staleCount"
                  class="inline-flex items-center rounded-full bg-warn-soft px-2 py-0.5 text-caption font-semibold text-warn"
                  data-testid="review-knowledge-stale"
                >
                  {{ group.staleCount }} out of date
                </span>
                <template v-if="group.sourceTaskCodes.length">
                  <span>from</span>
                  <TaskCodeChip v-for="code in group.sourceTaskCodes" :key="code" :code="code" />
                </template>
              </div>
            </div>
            <RouterLink v-slot="{ href, navigate }" :to="group.path" custom>
              <a
                :href="href"
                class="focus-ring inline-flex h-8 shrink-0 items-center rounded-control px-3.5 text-body"
                :class="index === 0 ? 'key-gold font-semibold' : 'key-slate'"
                data-testid="review-knowledge-open"
                @click="navigate"
              >
                Review {{ group.count }} {{ group.count === 1 ? 'change' : 'changes' }}
              </a>
            </RouterLink>
          </div>

          <ul
            v-if="group.pending.length"
            class="divide-y divide-border/65 border-t border-border bg-canvas/35"
            :aria-label="`Pending changes in ${group.projectTitle}`"
            data-testid="review-knowledge-preview"
          >
            <li
              v-for="change in group.pending"
              :key="change.id"
              class="grid min-h-9 items-center gap-3 py-1.5 pr-4 text-small"
              :class="narrow ? 'grid-cols-[8rem_minmax(0,1fr)_auto] pl-4' : 'grid-cols-[8.75rem_minmax(0,1fr)_auto] pl-12'"
              data-testid="review-knowledge-change"
            >
              <span class="inline-flex items-center gap-1.5 whitespace-nowrap text-text-muted">
                <KnowledgeGlyph :shape="change.subject" class="size-3.5" />
                <span>{{ verbOf(change) }}</span>
              </span>
              <span class="min-w-0 truncate font-medium text-text">{{ change.title }}</span>
              <span class="inline-flex items-center gap-2.5 whitespace-nowrap text-caption tabular-nums text-text-subtle">
                <span v-if="change.stale" class="font-medium text-warn">Out of date</span>
                <span v-if="change.runId" class="font-medium text-session-strong">Restructure</span>
                <span>{{ relativeTime(change.updatedAt) }}</span>
              </span>
            </li>
          </ul>
        </article>
      </section>
    </template>
  </div>
</template>
