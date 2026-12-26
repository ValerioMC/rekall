<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import ReviewEmpty from '@/features/review/components/ReviewEmpty.vue'
import ReviewProjectHeading from '@/features/review/components/ReviewProjectHeading.vue'
import ReviewTaskGroup from '@/features/review/components/ReviewTaskGroup.vue'
import { useKnowledgeChangesStore } from '@/features/knowledge/store/changes.store'
import { useOpenClaimInPlan } from '@/features/review/composables/useOpenClaimInPlan'
import { useReviewEvidence } from '@/features/review/composables/useReviewEvidence'
import { useReviewKeys } from '@/features/review/composables/useReviewKeys'
import { claimCount, groupByProject } from '@/features/review/lib/review-groups'
import { keyAfterLeaving } from '@/features/review/lib/review-selection'
import type { ProjectId } from '@/model/branded'
import { useConsoleStore } from '@/stores/console.store'

const store = useConsoleStore()
const route = useRoute()
const router = useRouter()
const { reviewQueue, isLoading, tasks, projects } = storeToRefs(store)
const knowledgeChanges = useKnowledgeChangesStore()
const openInPlan = useOpenClaimInPlan()

const filter = ref('')
const taskById = computed(() => new Map(tasks.value.map((task) => [task.id, task])))
const projectById = computed(() => new Map(projects.value.map((project) => [project.id, project])))
const groups = computed(() => {
  const query = filter.value.trim().toLowerCase()
  const matching = query
    ? reviewQueue.value.filter((item) => {
        const task = taskById.value.get(item.taskId)
        return [task?.companyName, task?.projectTitle, item.taskTitle, item.stepTitle, item.anchor].some((value) => value?.toLowerCase().includes(query))
      })
    : reviewQueue.value
  return groupByProject(matching, taskById.value)
})
const waitingByProject = computed(
  () => new Map(groupByProject(reviewQueue.value, taskById.value).map((project) => [project.projectId, claimCount(project)]))
)
const items = computed(() => groups.value.flatMap((group) => group.tasks.flatMap((task) => task.items)))

const keyInUrl = computed(() => (route.name === 'review' && typeof route.params.key === 'string' ? route.params.key : null))
const current = computed(() => items.value.find((item) => item.key === keyInUrl.value) ?? items.value[0] ?? null)
const currentIndex = computed(() => items.value.findIndex((item) => item.key === current.value?.key))
const canGoPrevious = computed(() => currentIndex.value > 0)
const canGoNext = computed(() => items.value.length > 0 && currentIndex.value < items.value.length - 1)
useReviewEvidence(items)

async function show(key: string | null): Promise<void> {
  if (route.name !== 'review') return
  await router.replace(key === null ? { name: 'review' } : { name: 'review', params: { key } })
}

function waitingIn(projectId: ProjectId): string {
  const count = waitingByProject.value.get(projectId) ?? 0
  return `${count} ${count === 1 ? 'claim' : 'claims'} waiting`
}

function move(by: 1 | -1): void {
  const target = items.value[Math.min(items.value.length - 1, Math.max(0, currentIndex.value + by))]
  if (target) void show(target.key)
}

useReviewKeys({
  next: () => move(1),
  previous: () => move(-1),
  open: () => current.value && openInPlan(current.value)
})

// A key in the URL that no longer waits (decided on its Plan, or filtered out) hands the selection to its neighbour.
watch(
  [items, isLoading, keyInUrl],
  ([now, loading, key], previous) => {
    if (loading || route.name !== 'review') return
    const target = key === null ? (now[0]?.key ?? null) : keyAfterLeaving(previous?.[0] ?? now, now, key)
    if (target !== key) void show(target)
  },
  { immediate: true }
)

defineExpose({ canGoPrevious, canGoNext, move })
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col" data-testid="review-claims-pane">
    <div v-if="reviewQueue.length" class="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
      <input
        v-model="filter"
        aria-label="Filter reviews by company, project or task"
        type="search"
        placeholder="Filter by company, project or task"
        class="focus-ring h-8 w-70 max-w-full rounded-control border border-border-field bg-canvas px-2.5 text-small text-text placeholder:text-text-subtle hover:border-border-strong"
        data-testid="review-filter"
      />
      <span class="text-caption tabular-nums text-text-muted">
        <template v-if="filter.trim()">{{ items.length }} matching · </template>Projects and tasks by longest-waiting claim
      </span>
    </div>

    <section v-if="items.length" class="@container flex shrink-0 flex-col gap-5" aria-label="Waiting for review" data-testid="review-list">
      <section
        v-for="project in groups"
        :key="project.projectId"
        :aria-labelledby="`claim-project-${project.projectId}`"
        class="overflow-hidden rounded-card border border-border bg-surface"
        data-testid="review-project"
      >
        <ReviewProjectHeading
          :heading-id="`claim-project-${project.projectId}`"
          :project-id="project.projectId"
          :title="project.projectTitle"
          :company="project.companyName"
          :waiting="waitingIn(project.projectId)"
          :project="projectById.get(project.projectId)"
        />
        <ReviewTaskGroup
          v-for="group in project.tasks"
          :key="group.taskId"
          :group="group"
          :selected-key="current?.key ?? null"
          @open="openInPlan"
        />
      </section>
    </section>

    <div v-else-if="reviewQueue.length" class="flex flex-col items-center gap-3 py-12 text-center text-body text-text-muted" data-testid="review-no-results">
      <p>No reviews match your filter.</p>
      <AppButton size="sm" variant="quiet" data-testid="review-clear-filter" @click="filter = ''">Clear filter</AppButton>
    </div>

    <div v-else-if="knowledgeChanges.total" class="grid min-h-0 flex-1 place-items-center px-6 py-10 text-center">
      <div class="flex max-w-md flex-col items-center gap-3.5">
        <p class="text-title font-semibold text-text" data-testid="review-no-claim">No claim waits for you.</p>
        <p class="text-body text-text-muted">
          {{ knowledgeChanges.total }} knowledge {{ knowledgeChanges.total === 1 ? 'change' : 'changes' }}
          across {{ knowledgeChanges.waitingProjects.length }} {{ knowledgeChanges.waitingProjects.length === 1 ? 'project' : 'projects' }}
          still wait in Knowledge.
        </p>
        <RouterLink
          to="/review/knowledge"
          class="focus-ring key-gold inline-flex h-8 items-center rounded-control px-3.5 text-body font-semibold"
          data-testid="review-jump-knowledge"
        >
          Review {{ knowledgeChanges.total }} knowledge {{ knowledgeChanges.total === 1 ? 'change' : 'changes' }}
        </RouterLink>
      </div>
    </div>

    <ReviewEmpty v-else />
  </div>
</template>
