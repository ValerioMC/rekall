<script setup lang="ts">
import { computed } from 'vue'
import { storeToRefs } from 'pinia'
import AppButton from '@/components/ui/AppButton.vue'
import { AsyncMarkdownEditor as AppMarkdownEditor } from '@/components/ui/AsyncMarkdownEditor'
import AppModeToggle from '@/components/ui/AppModeToggle.vue'
import { useDescriptionDraft } from '@/features/catalog/composables/useDescriptionDraft'
import { useSelectedProjectTasks } from '@/features/catalog/composables/useSelectedProjectTasks'
import { useProjectPageReferences } from '@/features/project/composables/useProjectPageReferences'
import { useSelectedProjectComponents } from '@/features/project/composables/useSelectedProjectComponents'
import { useSelectedProjectConnections } from '@/features/connection/composables/useSelectedProjectConnections'
import { usePreferencesStore } from '@/features/settings/store/preferences.store'
import { columnMaxWidth } from '@/features/task/model/task-width'
import { useConsoleStore } from '@/stores/console.store'

const { selectedTask } = storeToRefs(useConsoleStore())
const preferences = usePreferencesStore()
const { draft, showEditor, mode, scheduleSave, beginWriting } = useDescriptionDraft()

const projectComponents = useSelectedProjectComponents()
const projectConnections = useSelectedProjectConnections()
const projectTasks = useSelectedProjectTasks()
const { projectPages, openProjectPage } = useProjectPageReferences(() => selectedTask.value?.projectId)

const columnStyle = computed(() => ({ maxWidth: columnMaxWidth(preferences.taskWidth) }))
</script>

<template>
  <section v-if="selectedTask" class="flex min-w-0 flex-1 flex-col" aria-label="Description" data-testid="epic-description">
    <header class="flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border px-6 py-2">
      <h2 class="text-heading font-medium text-text">Description</h2>
      <AppModeToggle v-if="showEditor" v-model="mode" class="border border-border bg-canvas" testid-prefix="epic-description-mode" />
    </header>

    <div v-if="!showEditor" class="flex flex-wrap items-center gap-3 px-6 py-5">
      <p class="min-w-0 flex-1 text-small leading-relaxed text-text-subtle">
        No description yet. Write the concept the tasks share: it reaches the context of each of them.
      </p>
      <AppButton size="sm" data-testid="epic-write-description" @click="beginWriting">
        <span class="text-accent" aria-hidden="true">+</span> Write it
      </AppButton>
    </div>

    <div
      v-else
      class="flex flex-1 flex-col pt-4 pb-6"
      :class="mode === 'write' ? 'min-h-0 px-3 @min-[62rem]/epic:px-6' : 'px-6 @min-[44rem]/epic:page-scroll'"
    >
      <p class="mb-4 shrink-0 text-small text-text-subtle" :class="mode === 'write' && 'px-3 @min-[62rem]/epic:px-0'">Included in the context of every task in this epic</p>
      <div class="min-h-0 flex-1" :style="columnStyle" data-testid="epic-description-column">
        <Transition name="fade-quick" mode="out-in">
          <AppMarkdownEditor
            v-if="mode === 'write'"
            key="write"
            v-model="draft"
            class="epic-description-editor"
            height="100%"
            :page-fullscreen="false"
            :path-root="selectedTask.projectRepoFolder"
            :picture-owner="{ kind: 'TASK', id: selectedTask.id }"
            :components="projectComponents"
            :connections="projectConnections"
            :tasks="projectTasks"
            :pages="projectPages"
            @update:model-value="scheduleSave"
          />
          <AppMarkdownEditor
            v-else
            key="read"
            class="epic-description-preview"
            :model-value="draft"
            :components="projectComponents"
            :connections="projectConnections"
            :tasks="projectTasks"
            :pages="projectPages"
            readonly
            :read-settings="false"
            @open-page="openProjectPage"
          />
        </Transition>
      </div>
    </div>
  </section>
</template>

<style scoped>
.epic-description-preview :deep(.md-editor-preview) {
  padding: 0 0 2rem !important;
}

@container epic (width < 62rem) {
  .epic-description-editor :deep(.md-editor-toolbar-wrapper) {
    padding: 4px;
  }

  .epic-description-editor :deep(.md-editor-toolbar-left),
  .epic-description-editor :deep(.md-editor-toolbar-right) {
    display: contents;
  }

  .epic-description-editor :deep(.md-editor-toolbar-item) {
    margin: 0;
    padding: 0 4px;
  }

  .epic-description-editor :deep(.cm-line) {
    padding-inline: 8px;
  }
}
</style>
