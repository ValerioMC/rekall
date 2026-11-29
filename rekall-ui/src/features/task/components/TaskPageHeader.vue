<script setup lang="ts">
import { codedTitle } from '@/features/catalog/model/task-code'
import { RouterLink } from 'vue-router'
import PullRequestMark from '@/features/catalog/components/PullRequestMark.vue'
import TaskTrackerMark from '@/features/catalog/components/TaskTrackerMark.vue'
import TaskActions from '@/features/task/components/TaskActions.vue'
import { TASK_WITHOUT_FOLDER } from '@/features/knowledge/lib/task-session-refusal'
import type { Task } from '@/features/catalog/model/catalog'

/**
 * The two lines above the tabs: where the task sits with what to do to it on the same line, and
 * its title beneath, with the task manager issue and the pull request beside it. Status and anchor live in the properties bar, width on the tab strip.
 */
defineProps<{ task: Task }>()
</script>

<template>
  <header class="px-6 pt-2.5" data-testid="task-header">
    <div class="flex min-h-8 items-center gap-3 @max-[46rem]/task:[&_[data-label]]:hidden">
      <nav class="flex min-w-0 flex-1 items-center gap-2 text-small text-text-muted" aria-label="Where this task is">
        <RouterLink
          :to="{ name: 'project-detail', params: { id: task.projectId } }"
          class="focus-ring min-w-0 truncate rounded-key hover:text-text"
          data-testid="crumb-project"
        >
          {{ task.companyName }} · {{ task.projectTitle }}
        </RouterLink>
      </nav>
      <TaskActions :task="task" />
    </div>
    <p v-if="!task.projectRepoFolder" class="mt-1 text-right text-caption text-warn" data-testid="task-folder-reason">
      {{ TASK_WITHOUT_FOLDER }}
    </p>

    <div class="mt-0.5 flex min-w-0 items-center gap-2">
      <h1 class="min-w-0 truncate text-heading font-semibold tracking-[-0.015em] text-text" data-testid="task-title" :title="codedTitle(task)">
        {{ codedTitle(task) }}
      </h1>
      <TaskTrackerMark :task="task" />
      <PullRequestMark :task="task" />
    </div>
  </header>
</template>
