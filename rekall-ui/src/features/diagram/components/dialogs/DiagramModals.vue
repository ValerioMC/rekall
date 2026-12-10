<script setup lang="ts">
import AppConfirm from '@/components/ui/AppConfirm.vue'
import ExplainCodeDialog from './ExplainCodeDialog.vue'
import GenerateDiagramDialog from './GenerateDiagramDialog.vue'
import ImportDiagramDialog from './ImportDiagramDialog.vue'
import SessionDrawer from '@/features/claude/components/SessionDrawer.vue'
import type { Project, Task } from '@/features/catalog/model/catalog'
import type { Terminal } from '@/features/claude/model/terminal'
import type { DiagramDraft } from '@/features/diagram/model/diagram'
import type { GenerationRequest } from '@/features/diagram/store/diagram.store'
import type { ProjectId, TaskId } from '@/model/branded'

/** The dialogs and session drawer shared by the Library and Project diagram screens. */
defineProps<{
  projects: readonly Project[]
  tasks: readonly Task[]
  initialProjectId: ProjectId | null
  initialTaskId: TaskId | null
  watched: Terminal | null
  showGenerate: boolean
  showExplain: boolean
  showImport: boolean
  confirmingDelete: boolean
  sending: boolean
  importing: boolean
  importRefusal: string | null
  deleteBlast: string
}>()

const emit = defineEmits<{
  closeSession: []
  stopSession: []
  cancelGenerate: []
  generate: [request: GenerationRequest]
  cancelExplain: []
  explain: [request: GenerationRequest]
  cancelImport: []
  import: [draft: DiagramDraft]
  cancelDelete: []
  confirmDelete: []
}>()
</script>

<template>
  <Transition name="fade-quick">
    <SessionDrawer v-if="watched" :key="watched.id" :terminal="watched" @close="emit('closeSession')" @stop="emit('stopSession')" />
  </Transition>

  <Transition name="dialog">
    <GenerateDiagramDialog
      v-if="showGenerate"
      :projects="projects"
      :tasks="tasks"
      :initial-project-id="initialProjectId"
      :initial-task-id="initialTaskId"
      :sending="sending"
      @cancel="emit('cancelGenerate')"
      @generate="emit('generate', $event)"
    />
  </Transition>

  <Transition name="dialog">
    <ExplainCodeDialog
      v-if="showExplain"
      :projects="projects"
      :tasks="tasks"
      :initial-project-id="initialProjectId"
      :initial-task-id="initialTaskId"
      :sending="sending"
      @cancel="emit('cancelExplain')"
      @explain="emit('explain', $event)"
    />
  </Transition>

  <Transition name="dialog">
    <ImportDiagramDialog
      v-if="showImport"
      :projects="projects"
      :tasks="tasks"
      :initial-project-id="initialProjectId"
      :sending="importing"
      :refusal="importRefusal"
      @cancel="emit('cancelImport')"
      @import="emit('import', $event)"
    />
  </Transition>

  <Transition name="dialog">
    <AppConfirm
      v-if="confirmingDelete"
      title="Delete this diagram?"
      body="The diagram goes; nothing else does. A session can generate it again."
      :blast="deleteBlast"
      confirm-label="Delete diagram"
      @cancel="emit('cancelDelete')"
      @confirm="emit('confirmDelete')"
    />
  </Transition>
</template>
