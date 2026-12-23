<script setup lang="ts">
import { computed } from 'vue'
import { codedTitle } from '@/features/catalog/model/task-code'
import { isEpic, type Task } from '@/features/catalog/model/catalog'
import { RouterLink } from 'vue-router'
import EpicGlyph from '@/features/catalog/components/epic/EpicGlyph.vue'
import PullRequestMark from '@/features/catalog/components/PullRequestMark.vue'
import TaskTrackerMark from '@/features/catalog/components/TaskTrackerMark.vue'
import TaskLabelsStrip from '@/features/catalog/components/TaskLabelsStrip.vue'
import { useTalkRefusal } from '@/features/talk/composables/useTalkRefusal'
import type { TalkSubject } from '@/features/talk/model/talk'
import { useTalkStore } from '@/features/talk/store/talk.store'
import TaskActions from '@/features/task/components/TaskActions.vue'
import { TASK_WITHOUT_FOLDER } from '@/features/knowledge/lib/task-session-refusal'

/**
 * The two lines above the tabs: where the task sits with what to do to it on the same line, and
 * its title beneath, with the tracker references, tag and skills. Status and anchor live in the properties bar, width on the tab strip.
 */
const props = defineProps<{ task: Task }>()
const epic = computed(() => isEpic(props.task))
const subject = computed<TalkSubject>(() => ({ kind: 'task', taskId: props.task.id }))
const refusal = useTalkRefusal(() => subject.value)
const talk = useTalkStore()
const talkRefusal = computed(() => (talk.isAbout(subject.value) ? null : refusal.value))
</script>

<template>
  <header class="px-6 pt-2.5 pb-3" data-testid="task-header">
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
    <p v-if="!task.projectRepoFolder" class="mt-1 text-right text-caption text-text-muted" data-testid="task-folder-reason">
      {{ TASK_WITHOUT_FOLDER }}
    </p>
    <p v-else-if="talkRefusal" class="mt-1 text-right text-caption text-text-muted" data-testid="talk-reason">{{ talkRefusal }}</p>

    <div class="mt-0.5 flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
      <div class="flex min-w-0 flex-[1_1_18rem] items-center gap-2">
        <EpicGlyph v-if="epic" :size="22" />
        <h1 class="min-w-0 wrap-anywhere tracking-[-0.015em] text-text" :class="epic ? 'text-display font-medium' : 'text-heading font-semibold'" data-testid="task-title" :title="codedTitle(task)">
          <span v-if="epic" class="sr-only">Epic </span>{{ epic ? task.title : codedTitle(task) }}
        </h1>
        <TaskTrackerMark :task="task" />
        <PullRequestMark :task="task" />
      </div>
      <TaskLabelsStrip :task="task" class="max-w-full" />
    </div>
  </header>
</template>
