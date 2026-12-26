<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { RouterLink } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import { useAsyncAction } from '@/composables/useAsyncAction'
import KnowledgeGlyph from '@/features/knowledge/components/KnowledgeGlyph.vue'
import KnowledgeReviewRow from '@/features/knowledge/components/KnowledgeReviewRow.vue'
import { useKnowledgeStream } from '@/features/knowledge/composables/useKnowledgeStream'
import { buildKnowledgeReviewGroup, filterKnowledgeReviewGroups } from '@/features/knowledge/lib/review-groups'
import { useKnowledgeChangesStore } from '@/features/knowledge/store/changes.store'
import { useProjectComponentStream } from '@/features/project/composables/useProjectComponentStream'
import { useProjectSectionStream } from '@/features/project/composables/useProjectSectionStream'
import ReviewProjectHeading from '@/features/review/components/ReviewProjectHeading.vue'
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
  <div class="flex min-h-0 flex-1 flex-col" data-testid="review-knowledge-pane">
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

      <section v-else class="@container flex flex-col gap-5" aria-label="Projects with waiting knowledge changes" data-testid="review-knowledge">
        <article
          v-for="(group, index) in visibleGroups"
          :key="group.projectId"
          class="overflow-hidden rounded-card border border-border bg-surface"
          :aria-labelledby="`knowledge-project-${group.projectId}`"
          :data-testid="`review-knowledge-${group.projectId}`"
        >
          <ReviewProjectHeading
            :heading-id="`knowledge-project-${group.projectId}`"
            :project-id="group.projectId"
            :title="group.projectTitle"
            :company="group.companyName"
            :waiting="`${group.count} ${group.count === 1 ? 'change' : 'changes'} waiting`"
            :project="projectById.get(group.projectId)"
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
            <template #action>
              <RouterLink v-slot="{ href, navigate }" :to="group.path" custom>
                <a
                  :href="href"
                  class="review-open focus-ring inline-flex h-7 w-full items-center justify-center rounded-control px-2.5 text-caption"
                  :class="index === 0 ? 'key-gold font-semibold' : 'key-slate font-medium'"
                  data-testid="review-knowledge-open"
                  @click="navigate"
                >
                  Review {{ group.count }} {{ group.count === 1 ? 'change' : 'changes' }}
                </a>
              </RouterLink>
            </template>
          </ReviewProjectHeading>

          <ul
            v-if="group.pending.length"
            class="divide-y divide-border/65 bg-canvas/35"
            :aria-label="`Pending changes in ${group.projectTitle}`"
            data-testid="review-knowledge-preview"
          >
            <KnowledgeReviewRow v-for="change in group.pending" :key="change.id" :change="change" />
          </ul>
        </article>
      </section>
    </template>
  </div>
</template>

<style scoped>
.review-open.key-slate:not(:hover) { background: var(--color-surface); }
</style>
