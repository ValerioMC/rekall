<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { AsyncMarkdownEditor as AppMarkdownEditor } from '@/components/ui/AsyncMarkdownEditor'
import AppModeToggle from '@/components/ui/AppModeToggle.vue'
import DescriptionReviewBar from '@/features/catalog/components/DescriptionReviewBar.vue'
import { useConsoleStore } from '@/stores/console.store'
import { usePreferencesStore } from '@/features/settings/store/preferences.store'
import { columnMaxWidth } from '@/features/task/model/task-width'
import { useProjectPageReferences } from '@/features/project/composables/useProjectPageReferences'
import { useSelectedProjectComponents } from '@/features/project/composables/useSelectedProjectComponents'
import { useSelectedProjectConnections } from '@/features/connection/composables/useSelectedProjectConnections'
import { useSelectedProjectTasks } from '@/features/catalog/composables/useSelectedProjectTasks'
import { useDescriptionDraft } from '@/features/catalog/composables/useDescriptionDraft'
import DescriptionRewriteButton from '@/features/catalog/components/DescriptionRewriteButton.vue'
import DescriptionViewTabs from '@/features/catalog/components/DescriptionViewTabs.vue'
import RevisionRunBar from '@/features/feedback/components/RevisionRunBar.vue'
import RevisionsPanel from '@/features/feedback/components/RevisionsPanel.vue'
import type { DescriptionView } from '@/features/catalog/model/description-view'
import { useAsyncAction } from '@/composables/useAsyncAction'
import type { Feedback } from '@/features/feedback/model/feedback'
import VoiceDictationControl from '@/features/voice/components/VoiceDictationControl.vue'
import { useVoiceDictation } from '@/features/voice/composables/useVoiceDictation'

const store = useConsoleStore()
const { selectedTask, selectedTaskId, selectedTaskFeedback, waitingCount, runningPass } = storeToRefs(store)
const { run } = useAsyncAction()
const preferences = usePreferencesStore()
const editorStyle = computed(() => ({ maxWidth: columnMaxWidth(preferences.taskWidth) }))

const { draft, mode, scheduleSave, toggleMode } = useDescriptionDraft({ openEmptyInEditor: true })

const projectComponents = useSelectedProjectComponents()
const projectConnections = useSelectedProjectConnections()
const projectTasks = useSelectedProjectTasks()
const { projectPages, openProjectPage } = useProjectPageReferences(() => selectedTask.value?.projectId)

// The task-scoped review line, shown only while the task has no checklist.
const reviewState = computed(() => {
  const task = selectedTask.value
  return task && task.reviewActive && task.stepCount === 0 ? task.reviewState : null
})

const needsAttention = computed(() => waitingCount.value > 0 || runningPass.value !== null)
const view = ref<DescriptionView>('description')
const dictation = useVoiceDictation({
  getText: () => draft.value,
  setText: (value) => {
    draft.value = value
  },
  joinMode: 'paragraph',
  contextKey: () => `${selectedTaskId.value ?? ''}:${view.value}:${mode.value}`,
  onTextCommitted: scheduleSave
})

watch(
  selectedTaskId,
  (id) => {
    if (id !== null) void store.loadFeedback(id).catch(() => undefined)
  },
  { immediate: true }
)

watch(selectedTaskId, () => {
  view.value = 'description'
})

function discardRevision(entry: Feedback): void {
  void run(() => store.discardRevision(entry))
}

defineExpose({ toggleMode })
</script>

<template>
  <section class="flex min-h-0 min-w-0 flex-1 flex-col bg-canvas" aria-label="Description">
    <p v-if="!selectedTask" class="px-9 py-12 text-body text-text-muted">
      Pick a task to see what it is.
    </p>

    <template v-else>
      <div class="flex h-9 shrink-0 items-end gap-3 border-b border-border px-5" data-testid="description-view-strip">
        <DescriptionViewTabs v-model="view" :count="selectedTaskFeedback.length" :attention="needsAttention" :running="runningPass !== null" />
        <span class="flex-1" />
        <div class="flex items-center gap-1.5 pb-1" data-testid="description-actions">
          <VoiceDictationControl
            v-if="view === 'description' && mode === 'write'"
            :dictation="dictation"
            part="button"
          />
          <DescriptionRewriteButton
            :key="selectedTask.id"
            :task-id="selectedTask.id"
            :folder="selectedTask.projectRepoFolder"
            :class="{ invisible: view !== 'description' }"
            :inert="view !== 'description'"
          />
          <AppModeToggle
            v-model="mode"
            testid-prefix="description-mode"
            :class="{ invisible: view !== 'description' }"
            :inert="view !== 'description'"
          />
        </div>
      </div>

      <DescriptionReviewBar
        v-if="reviewState === 'RUNNING' || reviewState === 'CLAIMED' || reviewState === 'DONE'"
        :task="selectedTask"
        :review-state="reviewState"
      />

      <RevisionRunBar
        :key="selectedTask.id"
        :task-id="selectedTask.id"
        :folder="selectedTask.projectRepoFolder"
        :revisions-shown="view === 'revisions'"
        @show-revisions="view = 'revisions'"
      />

      <div v-if="view === 'revisions'" class="min-h-0 flex-1 page-scroll p-4" data-testid="revisions-view">
        <RevisionsPanel :entries="selectedTaskFeedback" @discard="discardRevision" />
      </div>

      <div v-else class="min-h-0 flex-1 page-scroll p-4">
        <div class="mx-auto flex h-full flex-col" :style="editorStyle" data-testid="description-editor-column">
          <VoiceDictationControl
            v-if="view === 'description' && mode === 'write'"
            :dictation="dictation"
            part="strip"
            standalone-strip
            strip-class="mb-2 mt-0 shrink-0"
          />
          <div class="min-h-0 flex-1">
            <Transition name="fade-quick" mode="out-in">
              <AppMarkdownEditor
                v-if="mode === 'write'"
                key="write"
                v-model="draft"
                height="100%"
                :page-fullscreen="false"
                :path-root="selectedTask?.projectRepoFolder"
                :picture-owner="selectedTask && { kind: 'TASK', id: selectedTask.id }"
                :components="projectComponents"
                :connections="projectConnections"
                :tasks="projectTasks"
                :pages="projectPages"
                @update:model-value="scheduleSave"
              />
              <AppMarkdownEditor v-else key="read" :model-value="draft" :components="projectComponents" :connections="projectConnections" :tasks="projectTasks" :pages="projectPages" readonly :read-settings="false" @open-page="openProjectPage" />
            </Transition>
          </div>
        </div>
      </div>

    </template>
  </section>
</template>
