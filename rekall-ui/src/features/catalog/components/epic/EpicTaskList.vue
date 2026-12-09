<script setup lang="ts">
import { computed, ref } from 'vue'
import CopyAnchorButton from '@/components/console/CopyAnchorButton.vue'
import AppButton from '@/components/ui/AppButton.vue'
import StatusPill, { type StatusPillTone } from '@/components/ui/StatusPill.vue'
import TagBadge from '@/components/ui/TagBadge.vue'
import TaskMark from '@/features/catalog/components/TaskMark.vue'
import EpicTaskPicker from '@/features/catalog/components/epic/EpicTaskPicker.vue'
import { TASK_STATUS_LABEL, type TaskStatus } from '@/features/catalog/model/task-status'
import TaskWork from '@/features/task/components/TaskWork.vue'
import { hasWork } from '@/features/task/lib/task-work'
import { taskRows } from '@/features/task/lib/task-rows'
import type { Task } from '@/features/catalog/model/catalog'
import type { TaskStep } from '@/features/steps/model/task-step'
import { taskMark } from '@/features/catalog/model/task-mark'
import type { TaskId } from '@/model/branded'

/** The tasks of the epic, oldest first, each with its status and how far its steps are. A row opens its task; its end takes it out of the epic. */
const props = defineProps<{ epic: Task; children: readonly Task[]; steps: readonly TaskStep[]; runningTaskIds: ReadonlySet<TaskId> }>()

const emit = defineEmits<{ open: [id: TaskId]; attach: [id: TaskId]; create: []; remove: [task: Task] }>()

const STATUS_TONE: Readonly<Record<TaskStatus, StatusPillTone>> = {
  IN_PROGRESS: 'progress',
  TODO: 'neutral',
  BLOCKED: 'danger',
  BACKLOG: 'neutral',
  DONE: 'done'
}

const isAttaching = ref(false)

const rows = computed(() => {
  const rowOf = new Map(taskRows(props.children, props.steps, () => 0).map((row) => [row.task.id, row]))
  return props.children.flatMap((task) => {
    const row = rowOf.get(task.id)
    return row ? [{ task, row, mark: taskMark(task, props.steps, props.runningTaskIds.has(task.id)) }] : []
  })
})

function attach(id: TaskId): void {
  isAttaching.value = false
  emit('attach', id)
}
</script>

<template>
  <section class="@container/epic-tasks flex min-w-0 flex-col" aria-label="Tasks of this epic" data-testid="epic-task-list">
    <header class="flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-2 px-4 py-2 @min-[36rem]/epic-tasks:px-6">
      <h2 class="text-heading font-medium text-text">Tasks</h2>
      <div class="flex flex-wrap gap-2">
        <AppButton :pressed="isAttaching || undefined" :aria-expanded="isAttaching" data-testid="epic-attach-task" @click="isAttaching = !isAttaching">
          Add existing
        </AppButton>
        <AppButton variant="primary" data-testid="epic-create-task" @click="emit('create')">
          <svg class="size-3.5" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M8 3.5v9m-4.5-4.5h9" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
          </svg>
          New task
        </AppButton>
      </div>
    </header>

    <slot name="progress" />

    <div class="min-h-0 flex-1 overflow-x-auto border-t border-border @min-[44rem]/epic:page-scroll">
      <Transition name="disclosure" @leave="(_element, done) => done()">
        <div v-if="isAttaching" class="border-b border-border bg-surface px-4 py-3 @min-[36rem]/epic-tasks:px-6">
          <EpicTaskPicker :epic="epic" @pick="attach" @close="isAttaching = false" />
        </div>
      </Transition>

      <p v-if="!children.length" class="px-4 py-6 text-small leading-relaxed text-text-subtle @min-[36rem]/epic-tasks:px-6">
        No task belongs to this epic yet. Add one that exists, or create a new one here.
      </p>

      <table v-else class="w-full min-w-80 table-fixed border-separate border-spacing-0 text-left">
        <thead class="sticky top-0 z-10 bg-surface text-caption text-text-muted">
          <tr>
            <th scope="col" class="border-b border-border py-2 pr-2 pl-4 font-medium @min-[36rem]/epic-tasks:pl-6">
              Task <span class="ml-1.5 font-normal text-text-subtle">Oldest first</span>
            </th>
            <th scope="col" class="w-28 border-b border-border pr-2 font-medium @min-[36rem]/epic-tasks:w-40">Status</th>
            <th scope="col" class="w-20 border-b border-border pr-2 font-medium @min-[36rem]/epic-tasks:w-40">Steps</th>
            <th scope="col" class="w-10 border-b border-border @min-[36rem]/epic-tasks:w-12"><span class="sr-only">Membership</span></th>
          </tr>
        </thead>
        <TransitionGroup tag="tbody" name="project-list" @leave="(_element, done) => done()">
          <tr
            v-for="{ task, row, mark } in rows"
            :key="task.id"
            class="h-12 cursor-pointer hover:bg-surface focus-within:bg-surface"
            @click="emit('open', task.id)"
          >
            <td class="border-b border-border py-1 pr-2 pl-4 @min-[36rem]/epic-tasks:pl-6">
              <div class="flex items-start gap-2">
                <span class="mt-1 grid size-3.5 shrink-0 place-items-center">
                  <TaskMark :state="mark.state" :status="task.status" :accepted="mark.accepted" />
                </span>
                <div class="min-w-0">
                  <div class="flex min-w-0 flex-wrap items-center gap-x-2">
                    <button
                      type="button"
                      class="focus-ring min-w-0 cursor-pointer rounded-key text-left text-body font-medium break-words text-text hover:underline"
                      data-testid="epic-task-row"
                      @click.stop="emit('open', task.id)"
                    >
                      {{ task.title }}
                    </button>
                    <TagBadge
                      v-if="task.tagId && task.tagName && task.tagIcon && task.tagColor"
                      class="max-w-full"
                      :name="task.tagName"
                      :icon="task.tagIcon"
                      :color="task.tagColor"
                    />
                  </div>
                  <div class="flex items-center gap-1">
                    <span class="truncate font-mono text-caption text-anchor" :title="task.code">{{ task.code }}</span>
                    <CopyAnchorButton :anchor="task.anchor" @click.stop />
                  </div>
                </div>
              </div>
            </td>
            <td class="border-b border-border pr-2">
              <span class="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <TaskWork v-if="hasWork(row)" :row="row" :words="false" />
                <StatusPill :tone="STATUS_TONE[task.status]" data-testid="epic-task-status">{{ TASK_STATUS_LABEL[task.status] }}</StatusPill>
              </span>
            </td>
            <td class="border-b border-border pr-2">
              <div class="flex flex-wrap items-center gap-x-2">
                <template v-if="task.stepCount > 0">
                  <span
                    class="hidden h-1.5 w-12 shrink-0 overflow-hidden rounded-full bg-surface-raised @min-[36rem]/epic-tasks:flex"
                    :title="`${task.stepsDone} of ${task.stepCount} steps done`"
                    aria-hidden="true"
                  >
                    <span
                      class="h-full w-full origin-left rounded-full transition-transform duration-(--motion-move)"
                      :class="task.stepsDone === task.stepCount ? 'bg-safe' : 'bg-accent'"
                      :style="{ transform: `scaleX(${task.stepsDone / task.stepCount})` }"
                    />
                  </span>
                  <span class="font-mono text-caption tabular-nums text-text-muted">{{ task.stepsDone }}/{{ task.stepCount }}</span>
                </template>
                <span v-else class="text-caption text-text-subtle">No checklist</span>
              </div>
            </td>
            <td class="border-b border-border">
              <button
                type="button"
                class="focus-ring grid size-7 cursor-pointer place-items-center rounded-control text-text-subtle transition-colors duration-(--motion-quick) hover:bg-danger-soft hover:text-danger"
                :title="`Take ${task.title} out of the epic`"
                :aria-label="`Take ${task.title} out of the epic`"
                data-testid="epic-remove-task"
                @click.stop="emit('remove', task)"
              >
                <svg class="size-3" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                  <path d="M3 3l6 6M9 3l-6 6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
                </svg>
              </button>
            </td>
          </tr>
        </TransitionGroup>
      </table>
    </div>
  </section>
</template>
