<script setup lang="ts">
import AppInput from '@/components/ui/AppInput.vue'
import { AsyncMarkdownEditor as AppMarkdownEditor } from '@/components/ui/AsyncMarkdownEditor'
import AppModeToggle from '@/components/ui/AppModeToggle.vue'
import StepGuideReading from '@/features/steps/components/StepGuideReading.vue'
import { useProjectPageReferences } from '@/features/project/composables/useProjectPageReferences'
import { useSelectedProjectComponents } from '@/features/project/composables/useSelectedProjectComponents'
import { useSelectedProjectConnections } from '@/features/connection/composables/useSelectedProjectConnections'
import { useSelectedProjectTasks } from '@/features/catalog/composables/useSelectedProjectTasks'
import { useStepEditor } from '@/features/steps/composables/useStepEditor'
import { useConsoleStore } from '@/stores/console.store'
import type { TaskId } from '@/model/branded'

/**
 * The title and the open markdown text (guide or detail) of the step the checklist has open, to
 * write or to read, saved as it is typed. A checklist step and a draft share it, each with its own wording.
 */
defineProps<{
  /** Read flush inside a row, in a fixed-height writing surface; unset it reads and writes as a page that grows with its text. */
  compact?: boolean
  /** The title and the Write/Read switch live in the header above, so only the detail is drawn. */
  bare?: boolean
  stepTitle: string
  /** `step` or `draft`: the prefix of each field's test id. */
  testidPrefix: string
  /** The text is a guide: read it by its idea and checks when it has them. */
  leadIns?: boolean
  /** Puts the caret in the detail as it opens: a step just added is written at once. */
  autofocus?: boolean
  /** Names the text above it; a bare editor shows no header without one. */
  label?: string
  editorHeight: string
  placeholder: string
  emptyText: string
  writePrompt: string
  pathRoot: string | null | undefined
  /** The task the step belongs to, whose folder keeps the pictures of the detail. */
  taskId: TaskId
}>()

const { mode, title, text, scheduleSave } = useStepEditor()
const projectComponents = useSelectedProjectComponents()
const projectConnections = useSelectedProjectConnections()
const projectTasks = useSelectedProjectTasks()
const store = useConsoleStore()
const { projectPages, openProjectPage } = useProjectPageReferences(() => store.selectedTask?.projectId)
</script>

<template>
  <div>
    <div v-if="!bare || label" class="mb-2 flex items-center gap-2">
      <span class="eyebrow" :data-testid="`${testidPrefix}-detail-label`">{{ label }}</span>
      <span class="h-px flex-1 bg-border" aria-hidden="true" />
      <AppModeToggle v-if="!bare" v-model="mode" :testid-prefix="`${testidPrefix}-detail`" />
    </div>

    <Transition name="fade-quick" mode="out-in">
      <div v-if="mode === 'write'" key="write">
        <AppInput
          v-if="!bare"
          v-model="title"
          :aria-label="`Title of ${stepTitle}`"
          :data-testid="`${testidPrefix}-title-field`"
          @update:model-value="scheduleSave"
        />
        <div class="min-w-0" :class="[compact && 'overflow-hidden', !bare && 'mt-2']" :style="compact ? { height: editorHeight } : undefined">
          <AppMarkdownEditor
            v-model="text"
            :height="compact ? '100%' : editorHeight"
            :grow="!compact"
            :autofocus="autofocus"
            :path-root="pathRoot"
            :picture-owner="{ kind: 'TASK', id: taskId }"
            :components="projectComponents"
            :connections="projectConnections"
            :tasks="projectTasks"
            :pages="projectPages"
            :placeholder="placeholder"
            :data-testid="`${testidPrefix}-detail-field`"
            @update:model-value="scheduleSave"
          />
        </div>
      </div>

      <div v-else-if="text.trim()" key="read" class="min-w-0 overflow-x-auto" :class="compact ? 'step-detail' : 'step-reading'">
        <StepGuideReading v-if="leadIns" :markdown="text" :test-id="`${testidPrefix}-detail-read`">
          <template #default="{ text: part, testId }">
            <AppMarkdownEditor :model-value="part" :components="projectComponents" :connections="projectConnections" :tasks="projectTasks" :pages="projectPages" readonly :compact="compact" :read-settings="false" :data-testid="testId" @open-page="openProjectPage" />
          </template>
        </StepGuideReading>
        <AppMarkdownEditor v-else :model-value="text" :components="projectComponents" :connections="projectConnections" :tasks="projectTasks" :pages="projectPages" readonly :compact="compact" :read-settings="false" :data-testid="`${testidPrefix}-detail-read`" @open-page="openProjectPage" />
      </div>

      <p v-else key="empty" class="py-1 text-small text-text-subtle">
        {{ emptyText }}
        <button class="focus-ring text-accent underline-offset-2 hover:underline" @click="mode = 'write'">
          {{ writePrompt }}
        </button>
      </p>
    </Transition>
  </div>
</template>

<style scoped>
/* The detail fills the pane: prose, tables, diagrams and code all take its width. */
.step-reading :deep(.md-editor-preview) {
  max-width: none;
  margin-inline: 0 !important;
  padding: 0 0 8px !important;
}

.step-detail :deep(.md-editor-preview) h1,
.step-detail :deep(.md-editor-preview) h2 {
  font-size: var(--text-body);
  margin-top: 0.6em;
}

.step-detail :deep(.md-editor-preview) h3,
.step-detail :deep(.md-editor-preview) h4 {
  font-size: var(--text-body);
  margin-top: 0.6em;
}

.step-detail :deep(.md-editor-preview) > :first-child {
  margin-top: 0;
}

.step-detail :deep(.md-editor-preview) p,
.step-detail :deep(.md-editor-preview) ul,
.step-detail :deep(.md-editor-preview) ol {
  margin-block: 0.5em;
}
</style>
