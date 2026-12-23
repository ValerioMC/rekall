<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import StatusPill from '@/components/ui/StatusPill.vue'
import KnowledgeGlyph from '@/features/knowledge/components/KnowledgeGlyph.vue'
import KnowledgeUpkeep from '@/features/knowledge/components/KnowledgeUpkeep.vue'
import ProjectComponentRail from '@/features/project/components/ProjectComponentRail.vue'
import ProjectSectionRail from '@/features/project/components/ProjectSectionRail.vue'
import type { KnowledgeCoverage } from '@/features/knowledge/model/coverage'
import type { Direction } from '@/common/list-order'
import type { ProjectComponent } from '@/features/project/model/project-component'
import type { ProjectSection } from '@/features/project/model/project-section'
import type { SectionContext } from '@/features/project/model/section-context'
import type { TalkSubject } from '@/features/talk/model/talk'
import type { ProjectComponentId, ProjectSectionId, SectionContextId } from '@/model/branded'

/** The index of a knowledge base: Where to find it, the waiting changes, a switch between pages and components, and its upkeep at the foot. */
const props = defineProps<{
  placesPath: string
  placesShown: boolean
  entryCount: number
  changesPath: string
  changesShown: boolean
  waitingCount: number
  changesLoaded: boolean
  /** The pages a waiting change would rewrite or remove. */
  changedPageIds: ReadonlySet<ProjectSectionId>
  /** The changes of a restructure that are applied and wait to be kept or reverted. */
  onTrialCount: number
  /** The pages a restructure on trial wrote. */
  trialPageIds: ReadonlySet<ProjectSectionId>
  contexts: readonly SectionContext[]
  sections: readonly ProjectSection[]
  selectedPageId: ProjectSectionId | null
  loadingPages: boolean
  creatingPage: boolean
  components: readonly ProjectComponent[]
  projectFolder: string | null
  selectedComponentId: ProjectComponentId | null
  loadingComponents: boolean
  talkSubject: TalkSubject
  coverage: KnowledgeCoverage | null
  scanning: boolean
  launching: boolean
  sessionRefusal: string | null
  reviewsWrites: boolean
}>()

const emit = defineEmits<{
  create: [title: string, contextId: SectionContextId | null]
  createContext: [title: string]
  renameContext: [id: SectionContextId, title: string]
  moveContext: [id: SectionContextId, direction: Direction]
  deleteContext: [id: SectionContextId]
  movePage: [id: ProjectSectionId, contextId: SectionContextId, beforeId: ProjectSectionId | null]
  import: []
  addComponent: []
  scanTasks: []
  showScanSession: []
  restructure: []
  autoconfigure: []
  scanFolder: []
}>()

type RailView = 'pages' | 'components'

const pagesRail = ref<InstanceType<typeof ProjectSectionRail> | null>(null)
const railView = ref<RailView>(props.selectedComponentId !== null ? 'components' : 'pages')
const waitingGrew = ref(false)

watch(
  () => ({ count: props.waitingCount, loaded: props.changesLoaded }),
  (now, before) => {
    waitingGrew.value = before.loaded && now.count > before.count
  }
)

watch(
  () => props.selectedComponentId,
  (id) => {
    if (id !== null) railView.value = 'components'
  }
)

watch(
  () => props.selectedPageId,
  (id) => {
    if (id !== null) railView.value = 'pages'
  }
)

async function startNewPage(): Promise<void> {
  railView.value = 'pages'
  await nextTick()
  void pagesRail.value?.startNewPage()
}

defineExpose({ startNewPage })
</script>

<template>
  <nav class="flex min-h-0 flex-col pb-12" aria-label="Knowledge base" data-testid="knowledge-rail">
    <div class="flex min-h-0 flex-1 flex-col gap-2.5 pb-3">
      <div class="flex shrink-0 flex-col border-b border-border pb-2.5">
        <RouterLink v-slot="{ href, navigate }" :to="placesPath" custom>
          <a
            :href="href"
            class="focus-ring flex min-h-9 items-center gap-2.5 rounded-control border px-2.5 py-1 text-body text-text"
            :class="placesShown ? 'border-border-strong bg-surface-raised' : 'border-transparent hover:bg-surface'"
            :aria-current="placesShown ? 'page' : undefined"
            data-testid="rail-places"
            @click="navigate"
          >
            <svg class="size-3.5 shrink-0" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M8 14s4.5-4.2 4.5-8a4.5 4.5 0 0 0-9 0c0 3.8 4.5 8 4.5 8Zm0-6.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" />
            </svg>
            <span class="min-w-0 flex-1">Where to find it</span>
            <span class="text-caption tabular-nums text-text-subtle" data-testid="rail-entry-count">{{ entryCount }}</span>
          </a>
        </RouterLink>
        <RouterLink v-slot="{ href, navigate }" :to="changesPath" custom>
          <a
            :href="href"
            class="focus-ring flex min-h-9 items-center gap-2.5 rounded-control border px-2.5 py-1 text-body text-text"
            :class="changesShown ? 'border-border-strong bg-surface-raised' : 'border-transparent hover:bg-surface'"
            :aria-current="changesShown ? 'page' : undefined"
            data-testid="rail-changes"
            @click="navigate"
          >
            <KnowledgeGlyph shape="CHANGES" class="size-3.5" />
            <span class="min-w-0 flex-1">Changes</span>
            <StatusPill v-if="onTrialCount" tone="running" data-testid="rail-on-trial">trial</StatusPill>
            <span
              :key="waitingCount"
              class="text-caption tabular-nums"
              :class="[
                waitingCount ? 'min-w-5 rounded-full bg-surface-hover px-1.5 text-center text-micro font-semibold text-text-muted' : 'text-text-subtle',
                waitingGrew && 'count-settle'
              ]"
              data-testid="rail-change-count"
            >
              {{ waitingCount }}
            </span>
          </a>
        </RouterLink>
      </div>
      <div
        class="grid shrink-0 grid-cols-2 gap-0.5 rounded-control border border-border bg-surface p-0.5"
        role="group"
        aria-label="Knowledge index"
        data-testid="rail-switch"
      >
        <button
          type="button"
          class="focus-ring flex h-7 cursor-pointer items-center justify-center gap-1.5 rounded-key px-2 text-small font-medium transition-colors duration-(--motion-quick)"
          :class="railView === 'pages' ? 'bg-surface-raised text-text shadow-[var(--shadow-key)]' : 'text-text-muted hover:text-text'"
          :aria-pressed="railView === 'pages'"
          data-testid="rail-switch-pages"
          @click="railView = 'pages'"
        >
          <span>Pages</span>
          <span class="text-caption font-normal tabular-nums text-text-subtle" data-testid="rail-pages-count">{{ sections.length }}</span>
        </button>
        <button
          type="button"
          class="focus-ring flex h-7 cursor-pointer items-center justify-center gap-1.5 rounded-key px-2 text-small font-medium transition-colors duration-(--motion-quick)"
          :class="railView === 'components' ? 'bg-surface-raised text-text shadow-[var(--shadow-key)]' : 'text-text-muted hover:text-text'"
          :aria-pressed="railView === 'components'"
          data-testid="rail-switch-components"
          @click="railView = 'components'"
        >
          <span>Components</span>
          <span class="text-caption font-normal tabular-nums text-text-subtle" data-testid="rail-components-count">{{ components.length }}</span>
        </button>
      </div>
      <div class="flex min-h-0 flex-1 flex-col overflow-y-auto pr-0.5" data-testid="rail-scroll">
        <KeepAlive>
          <ProjectSectionRail
            v-if="railView === 'pages'"
            ref="pagesRail"
            :contexts="contexts"
            :sections="sections"
            :selected-id="selectedPageId"
            :changed-ids="changedPageIds"
            :trial-ids="trialPageIds"
            :loading="loadingPages"
            :creating="creatingPage"
            :session-refusal="sessionRefusal"
            :reviews-writes="reviewsWrites"
            @create="(title, contextId) => emit('create', title, contextId)"
            @create-context="emit('createContext', $event)"
            @rename-context="(id, title) => emit('renameContext', id, title)"
            @move-context="(id, direction) => emit('moveContext', id, direction)"
            @delete-context="emit('deleteContext', $event)"
            @move-page="(id, contextId, beforeId) => emit('movePage', id, contextId, beforeId)"
            @autoconfigure="emit('autoconfigure')"
            @scan-folder="emit('scanFolder')"
            @import="emit('import')"
          />
          <ProjectComponentRail
            v-else
            :components="components"
            :selected-id="selectedComponentId"
            :loading="loadingComponents"
            :project-folder="projectFolder"
            @add="emit('addComponent')"
          />
        </KeepAlive>
      </div>
    </div>
    <KnowledgeUpkeep
      :talk-subject="talkSubject"
      :coverage="coverage"
      :scanning="scanning"
      :launching="launching"
      :session-refusal="sessionRefusal"
      :has-pages="sections.length > 0"
      @scan="emit('scanTasks')"
      @show="emit('showScanSession')"
      @restructure="emit('restructure')"
    />
  </nav>
</template>

<style scoped>
:root:not([data-motion='reduced']) .count-settle {
  animation: count-settle var(--motion-move) var(--ease-enter);
}

@keyframes count-settle {
  from {
    opacity: 0;
    transform: scale(0.9);
  }
}
</style>
