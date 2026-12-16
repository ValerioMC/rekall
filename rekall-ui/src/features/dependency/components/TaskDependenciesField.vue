<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { useConsoleStore } from '@/stores/console.store'
import { useDependenciesStore } from '@/features/dependency/store/dependencies.store'
import TaskDependencyPicker from '@/features/dependency/components/TaskDependencyPicker.vue'
import { dependencyStateText } from '@/features/dependency/model/dependency'
import { isEpic, type Task } from '@/features/catalog/model/catalog'
import type { TaskId } from '@/model/branded'

/**
 * The tasks of the same project this one waits for. The run queue does not start the task until
 * every one is accepted. Only the person sets this: a session has no tool for it.
 */
const props = defineProps<{ task: Task }>()

const store = useDependenciesStore()
const { tasks } = storeToRefs(useConsoleStore())
const { run } = useAsyncAction()
const picking = ref(false)
const addButton = ref<HTMLElement | null>(null)

const dependencies = computed(() => store.of(props.task.id))
const taskCodes = computed(() => new Map(tasks.value.map((task) => [task.id, task.code])))

const candidates = computed<Task[]>(() => {
  const chosen = new Set<TaskId>(dependencies.value.map((dependency) => dependency.taskId))
  return tasks.value
    .filter(
      (candidate) =>
        candidate.projectId === props.task.projectId &&
        candidate.id !== props.task.id &&
        !isEpic(candidate) &&
        !chosen.has(candidate.id)
    )
    .sort((left, right) => left.title.localeCompare(right.title))
})

watch(
  () => props.task.id,
  (taskId) => void run(() => store.load(taskId)),
  { immediate: true }
)

function add(dependsOn: TaskId): void {
  picking.value = false
  void run(() => store.add(props.task.id, dependsOn))
}

function remove(dependsOn: TaskId): void {
  void run(() => store.remove(props.task.id, dependsOn))
}
</script>

<template>
  <div v-if="!isEpic(task)" class="grid min-w-0 gap-1.5" data-testid="task-dependencies">
    <div class="flex min-w-0 items-center justify-between gap-2">
      <span class="text-small text-text-subtle">Depends on</span>
      <button
        ref="addButton"
        type="button"
        class="focus-ring inline-flex h-6 items-center gap-1 rounded-key border border-dashed border-border-strong px-2 text-caption text-text-muted transition-colors hover:border-anchor hover:text-anchor"
        :aria-expanded="picking"
        :aria-controls="picking ? 'task-dependency-picker' : undefined"
        aria-haspopup="dialog"
        aria-label="Add a task this one depends on"
        data-testid="task-dependency-add"
        @click="picking = !picking"
      >
        Add
      </button>
    </div>
    <div
      v-for="dependency in dependencies"
      :key="dependency.taskId"
      class="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-1 rounded-control border border-border bg-surface-raised px-2 py-1 text-caption"
      :class="dependency.met ? 'text-text-muted' : 'text-text'"
      :title="`${dependency.anchor}: ${dependencyStateText(dependency)}`"
      data-testid="task-dependency"
    >
      <span class="grid min-w-0">
        <span class="wrap-anywhere">{{ dependency.title }}</span>
        <span class="flex flex-wrap gap-x-1.5 text-text-subtle">
          <span v-if="taskCodes.get(dependency.taskId)" class="font-mono">{{ taskCodes.get(dependency.taskId) }}</span>
          <span>{{ dependencyStateText(dependency) }}</span>
        </span>
      </span>
      <button
        type="button"
        class="focus-ring grid size-5 shrink-0 place-items-center rounded-control text-text-subtle hover:text-text"
        :aria-label="`Stop depending on ${dependency.title}`"
        data-testid="task-dependency-remove"
        @click="remove(dependency.taskId)"
      >
        <svg class="size-3" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
        </svg>
      </button>
    </div>
    <TaskDependencyPicker
      v-if="picking && addButton"
      :tasks="candidates"
      :anchor="addButton"
      @pick="add"
      @close="picking = false"
    />
  </div>
</template>
