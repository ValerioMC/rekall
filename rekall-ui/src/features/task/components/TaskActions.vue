<script setup lang="ts">
import LaunchClaudeCodeButton from '@/features/claude/components/LaunchClaudeCodeButton.vue'
import OpenTerminalButton from '@/features/claude/components/OpenTerminalButton.vue'
import TaskPreviewControl from '@/features/preview/components/TaskPreviewControl.vue'
import ConvertToEpicButton from '@/features/task/components/ConvertToEpicButton.vue'
import LogCommitButton from '@/features/commits/components/LogCommitButton.vue'
import AddToKnowledgeKey from '@/features/knowledge/components/AddToKnowledgeKey.vue'
import TalkKey from '@/features/talk/components/TalkKey.vue'
import TaskEditButton from '@/features/task/components/TaskEditButton.vue'
import TaskDeleteButton from '@/features/task/components/TaskDeleteButton.vue'
import { isEpic, type Task } from '@/features/catalog/model/catalog'

/**
 * The task header owns these actions so the tabs do not repeat them.
 */
defineProps<{ task: Task }>()
</script>

<template>
  <div class="flex min-w-0 flex-wrap items-center justify-end gap-1.5" data-testid="task-actions">
    <TaskEditButton :task="task" />
    <LogCommitButton :task-id="task.id" :folder="task.projectRepoFolder" />
    <AddToKnowledgeKey :task-id="task.id" :folder="task.projectRepoFolder" />
    <LaunchClaudeCodeButton
      :task-id="task.id"
      :anchors="task.anchor"
      :folder="task.projectRepoFolder"
      missing-hint="Set this project's folder on its page to open a session from it"
    />
    <TaskPreviewControl :task="task" />
    <TalkKey :task="task" />
    <OpenTerminalButton v-if="task.status !== 'DONE'" :task-id="task.id" :folder="task.projectRepoFolder" :tone="isEpic(task) ? 'secondary' : 'primary'" />
    <ConvertToEpicButton v-if="!isEpic(task)" :task="task" />
    <TaskDeleteButton :task="task" />
  </div>
</template>
