<script setup lang="ts">
import CloseGlyph from '@/components/ui/CloseGlyph.vue'
import ChatGlyph from '@/features/chat/components/ChatGlyph.vue'
import type { Project, Task } from '@/features/catalog/model/catalog'
import type { SessionKind } from '@/features/claude/model/terminal'
import { TASK_STATUS_COLOR, TASK_STATUS_LABEL } from '@/features/catalog/model/task-status'
import TaskActivityMark from '@/features/workingset/components/TaskActivityMark.vue'
import { TASK_ACTIVITY_LABEL, type StepTally, type TaskActivity } from '@/features/workingset/model/task-activity'
import type { OpenPlace } from '@/features/workingset/model/working-set'
import type { TaskId } from '@/model/branded'

/**
 * Level 2 of the working-set bar: the project's task list, then a tab per open task. The dot is
 * the task's status, the bars its activity, the Plan key its executed steps, amber while claims wait.
 * A session adds a key that opens it, a terminal or a chat, lit while on screen.
 */
const props = defineProps<{
  project: Project
  tasks: readonly Task[]
  currentTaskId: TaskId | null
  listShown: boolean
  activities: ReadonlyMap<TaskId, TaskActivity>
  tallies: ReadonlyMap<TaskId, StepTally>
  reviewCounts: ReadonlyMap<TaskId, number>
  sessionKinds: ReadonlyMap<TaskId, SessionKind>
  shownKind: SessionKind | null
}>()

const emit = defineEmits<{ select: [place: OpenPlace]; close: [taskId: TaskId]; openSession: [taskId: TaskId] }>()

function selectTask(taskId: TaskId): void {
  emit('select', { projectId: props.project.id, taskId })
}

function selectList(): void {
  emit('select', { projectId: props.project.id, taskId: null })
}

function activityOf(task: Task): TaskActivity {
  return props.activities.get(task.id) ?? 'INACTIVE'
}

function tallyText(task: Task): string | null {
  const tally = props.tallies.get(task.id)
  return tally && tally.total > 0 ? `${tally.executed}/${tally.total}` : null
}

function waitingCount(task: Task): number {
  return props.reviewCounts.get(task.id) ?? 0
}

function isOnScreen(task: Task): boolean {
  return props.currentTaskId === task.id && props.shownKind === props.sessionKinds.get(task.id)
}

function keyName(task: Task): string {
  const kind = props.sessionKinds.get(task.id)
  return `Open the ${kind === 'CHAT' ? 'chat' : 'terminal'} of ${task.code}`
}

function planLabel(task: Task): string {
  const tally = props.tallies.get(task.id)
  const label = `Open Plan for ${task.code}, ${tally?.executed ?? 0} of ${tally?.total ?? 0} steps executed`
  const waiting = waitingCount(task)
  return waiting > 0 ? `${label}, ${waiting} waiting for your review` : label
}

function tabWidth(task: Task): string {
  const hasSession = props.sessionKinds.has(task.id)
  if (tallyText(task)) return hasSession ? 'max-w-[302px]' : 'max-w-[274px]'
  return hasSession ? 'max-w-[278px]' : 'max-w-[250px]'
}

const TAB_FLOOR = 'min-w-40'
</script>

<template>
  <div
    class="flex h-[38px] shrink-0 items-stretch gap-0.5 overflow-x-auto overflow-y-hidden border-b border-border bg-canvas px-3"
    role="tablist"
    :aria-label="`${project.title} tasks`"
    data-testid="working-set-tasks"
  >
    <button
      type="button"
      role="tab"
      class="focus-ring relative flex shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap pl-2.5 pr-3.5 font-medium transition-colors duration-(--motion-quick) hover:bg-surface hover:text-text"
      :class="listShown ? 'text-text after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:rounded-full after:bg-accent' : 'text-text-muted'"
      :aria-selected="listShown"
      data-testid="working-set-all-tasks"
      @click="selectList"
    >
      All tasks
      <span class="text-caption tabular-nums text-text-subtle">{{ project.taskCount }}</span>
    </button>
    <span class="my-2.5 mx-1.5 w-px shrink-0 bg-border" aria-hidden="true"></span>
    <div
      v-for="task in tasks"
      :key="task.id"
      class="group/tab relative flex shrink pr-1 transition-colors duration-(--motion-quick) hover:bg-surface hover:text-text"
      :class="[
        tabWidth(task),
        TAB_FLOOR,
        currentTaskId === task.id ? 'text-text after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:rounded-full after:bg-accent' : 'text-text-muted'
      ]"
      data-testid="working-set-task-tab"
    >
      <button
        v-if="sessionKinds.has(task.id)"
        type="button"
        class="focus-ring ml-1.5 grid size-[22px] shrink-0 place-items-center self-center rounded-key"
        :class="isOnScreen(task) ? 'key-lit' : 'key-quiet cursor-pointer'"
        :aria-pressed="isOnScreen(task)"
        :aria-label="keyName(task)"
        :title="keyName(task)"
        :data-testid="sessionKinds.get(task.id) === 'CHAT' ? 'working-set-task-chat' : 'working-set-task-terminal'"
        @click="emit('openSession', task.id)"
      >
        <ChatGlyph v-if="sessionKinds.get(task.id) === 'CHAT'" class="size-3.5" />
        <svg v-else class="size-3.5" viewBox="0 0 14 14" fill="none" aria-hidden="true">
          <path d="M3 4l3 3-3 3M7.5 10.5H11" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </button>
      <button
        type="button"
        role="tab"
        class="focus-ring flex min-w-0 cursor-pointer items-center gap-2 whitespace-nowrap pr-2"
        :class="sessionKinds.has(task.id) ? 'pl-2' : 'pl-3'"
        :aria-selected="currentTaskId === task.id"
        :title="`${task.code} ${task.title}, ${TASK_ACTIVITY_LABEL[activityOf(task)]}`"
        data-testid="working-set-task"
        @click="selectTask(task.id)"
      >
        <span class="flex shrink-0 items-center gap-1.5">
          <span
            class="size-2 shrink-0 rounded-full"
            :class="TASK_STATUS_COLOR[task.status]"
            role="img"
            :aria-label="TASK_STATUS_LABEL[task.status]"
          ></span>
          <TaskActivityMark :activity="activityOf(task)" />
        </span>
        <span class="shrink-0 font-mono text-caption text-text-subtle">{{ task.code }}</span>
        <span class="truncate">{{ task.title }}</span>
      </button>
      <RouterLink
        v-if="tallyText(task)"
        v-slot="{ href, navigate, isExactActive }"
        :to="{ name: 'task', params: { id: task.id, tab: 'plan' } }"
        custom
      >
        <a
          :href="href"
          class="focus-ring inline-flex h-[22px] shrink-0 items-center gap-1 self-center rounded-key px-1.5 font-mono text-caption tabular-nums"
          :class="waitingCount(task) > 0 ? 'bg-accent-soft text-accent-strong' : isExactActive ? 'key-lit' : 'key-quiet'"
          :aria-current="isExactActive ? 'page' : undefined"
          :title="planLabel(task)"
          :aria-label="planLabel(task)"
          :data-waiting="waitingCount(task) > 0 ? 'true' : undefined"
          data-testid="working-set-task-tally"
          @click="navigate"
        >
          <svg class="size-3.5" viewBox="0 0 14 14" fill="none" aria-hidden="true">
            <path d="M1.7 4l1 1 1.7-1.9M6.5 4h5.8M1.7 9.5l1 1 1.7-1.9M6.5 9.5h5.8" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
          {{ tallyText(task) }}
        </a>
      </RouterLink>
      <button
        type="button"
        class="focus-ring ml-1 grid size-[18px] shrink-0 cursor-pointer place-items-center self-center rounded-key text-text-subtle transition-colors duration-(--motion-quick) hover:bg-surface-hover hover:text-text"
        :aria-label="`Close ${task.code}`"
        :title="`Close ${task.code}`"
        data-testid="working-set-task-close"
        @click="emit('close', task.id)"
      >
        <CloseGlyph small />
      </button>
    </div>
    <button
      type="button"
      class="focus-ring ml-1 grid size-[26px] shrink-0 cursor-pointer place-items-center self-center rounded-key text-text-subtle transition-colors duration-(--motion-quick) hover:bg-surface-raised hover:text-text"
      aria-label="Open another task from the task list"
      title="Open another task from the task list"
      data-testid="working-set-add"
      @click="selectList"
    >
      <svg class="size-3.5" viewBox="0 0 14 14" fill="none" aria-hidden="true">
        <path d="M7 2.5v9M2.5 7h9" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
      </svg>
    </button>
    <span
      class="ml-auto shrink-0 self-center whitespace-nowrap pl-3 text-caption text-text-subtle max-[1099px]:hidden"
      title="1-9 open a project, [ and ] step through the open tasks, ` goes back to the previous place"
      data-testid="working-set-keys"
    >
      <span class="font-mono">[ ]</span> step · <span class="font-mono">`</span> back
    </span>
  </div>
</template>
