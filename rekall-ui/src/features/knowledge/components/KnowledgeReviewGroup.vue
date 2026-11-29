<script setup lang="ts">
import { computed, watch } from 'vue'
import { RouterLink } from 'vue-router'
import KnowledgeGlyph from '@/features/knowledge/components/KnowledgeGlyph.vue'
import TaskCodeChip from '@/features/knowledge/components/TaskCodeChip.vue'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { useKnowledgeStream } from '@/features/knowledge/composables/useKnowledgeStream'
import { knowledgePath } from '@/features/knowledge/lib/knowledge-address'
import { useKnowledgeChangesStore } from '@/features/knowledge/store/changes.store'
import { useConsoleStore } from '@/stores/console.store'
import type { ProjectId } from '@/model/branded'

/** The projects with waiting knowledge changes, on Review under the claims. Its key is amber only when no claim asks first. */
defineProps<{ claimsWaiting: boolean }>()

const store = useKnowledgeChangesStore()
const consoleStore = useConsoleStore()
const { run } = useAsyncAction()

const groups = computed(() => store.waitingProjects.map(groupOf))

function groupOf(projectId: ProjectId) {
  const pending = store.changesOf(projectId)?.pending ?? []
  return {
    projectId,
    title: consoleStore.projects.find((project) => project.id === projectId)?.title ?? '',
    count: store.pendingCountOf(projectId),
    codes: [...new Set(pending.flatMap((change) => change.sourceTaskCodes))],
    stale: pending.filter((change) => change.stale).length,
    path: knowledgePath(projectId, { view: 'changes', changeId: null })
  }
}

useKnowledgeStream((projectId) => void run(() => store.refresh(projectId)))

watch(
  () => store.waitingProjects.join(),
  () => void run(() => Promise.all(store.waitingProjects.map((projectId) => store.load(projectId)))),
  { immediate: true }
)
</script>

<template>
  <section v-if="groups.length" class="mt-7 flex flex-col gap-2" aria-label="Knowledge changes" data-testid="review-knowledge">
    <h2 class="text-title font-semibold text-text">Knowledge changes</h2>
    <article
      v-for="(group, index) in groups"
      :key="group.projectId"
      class="flex flex-wrap items-center gap-3.5 rounded-card border border-border bg-surface px-4 py-3"
      :data-testid="`review-knowledge-${group.projectId}`"
    >
      <KnowledgeGlyph shape="BOOK" class="size-4.5 text-text-muted" />
      <div class="min-w-0 flex-1">
        <p class="flex flex-wrap items-baseline gap-x-2">
          <b class="text-title font-semibold text-text">{{ group.title }}</b>
          <span class="text-body text-text-muted">{{ group.count }} {{ group.count === 1 ? 'change' : 'changes' }} waiting</span>
        </p>
        <div v-if="group.codes.length || group.stale" class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-small text-text-subtle">
          <template v-if="group.codes.length">
            <span>from</span>
            <TaskCodeChip v-for="code in group.codes" :key="code" :code="code" />
          </template>
          <span v-if="group.stale" class="rounded-full bg-warn-soft px-2 py-0.5 text-caption font-semibold text-warn">{{ group.stale }} out of date</span>
        </div>
      </div>
      <RouterLink v-slot="{ href, navigate }" :to="group.path" custom>
        <a
          :href="href"
          class="focus-ring inline-flex h-8 shrink-0 items-center rounded-control px-3.5 text-body"
          :class="!claimsWaiting && index === 0 ? 'key-gold font-semibold' : 'key-slate'"
          data-testid="review-knowledge-open"
          @click="navigate"
        >
          Review {{ group.count }} {{ group.count === 1 ? 'change' : 'changes' }}
        </a>
      </RouterLink>
    </article>
  </section>
</template>
