<script setup lang="ts">
import { computed, ref } from 'vue'
import { storeToRefs } from 'pinia'
import RecordDialog from '@/features/catalog/components/RecordDialog.vue'
import EpicDescription from '@/features/catalog/components/epic/EpicDescription.vue'
import EpicProgressPanel from '@/features/catalog/components/epic/EpicProgressPanel.vue'
import EpicTaskList from '@/features/catalog/components/epic/EpicTaskList.vue'
import { useConsoleStore } from '@/stores/console.store'
import { useToastStore } from '@/stores/toast.store'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { epicProgress, tasksOfEpic } from '@/features/catalog/model/epic'
import { taskDraft, type RecordDraft } from '@/features/catalog/model/record-draft'
import type { Task } from '@/features/catalog/model/catalog'
import type { TaskId } from '@/model/branded'

const store = useConsoleStore()
const { selectedTask, tasks, steps, runningEntries } = storeToRefs(store)
const toast = useToastStore()
const { run } = useAsyncAction()

const children = computed(() => (selectedTask.value ? tasksOfEpic(selectedTask.value.id, tasks.value) : []))
const childSteps = computed(() => {
  const ids = new Set(children.value.map((task) => task.id))
  return steps.value.filter((step) => ids.has(step.taskId))
})
const claimedStepTaskIds = computed(
  () => new Set(childSteps.value.filter((step) => step.state === 'CLAIMED').map((step) => step.taskId))
)
const progress = computed(() => epicProgress(children.value, claimedStepTaskIds.value))
const runningTaskIds = computed(() => new Set(runningEntries.value.map((entry) => entry.taskId)))

const creating = ref<RecordDraft | null>(null)

function openCreate(): void {
  const epic = selectedTask.value
  if (epic) creating.value = taskDraft(epic.projectId, undefined, epic.id)
}

async function attach(taskId: TaskId): Promise<void> {
  const epic = selectedTask.value
  const title = tasks.value.find((task) => task.id === taskId)?.title
  if (!epic || !title) return
  await run(() => store.setTaskEpic(taskId, epic.id), `${title} is in this epic.`)
}

/** Takes the task out without asking: the toast carries an Undo that files it back. */
async function remove(task: Task): Promise<void> {
  const epic = selectedTask.value
  if (!epic) return
  const removed = await run(async () => {
    await store.setTaskEpic(task.id, null)
    return true
  })
  if (!removed) return
  toast.notify(`${task.title} is out of this epic.`, {
    label: 'Undo',
    run: () => void run(() => store.setTaskEpic(task.id, epic.id))
  })
}
</script>

<template>
  <section v-if="selectedTask" class="@container/epic flex min-h-0 min-w-0 flex-1 bg-canvas" aria-label="Epic" data-testid="epic-pane">
    <div class="flex min-w-0 flex-1 flex-col overflow-y-auto @min-[44rem]/epic:grid @min-[44rem]/epic:grid-cols-[minmax(0,1fr)_minmax(17rem,35%)] @min-[44rem]/epic:overflow-hidden">
      <EpicTaskList
        class="shrink-0 @min-[44rem]/epic:min-h-0"
        :epic="selectedTask"
        :children="children"
        :steps="childSteps"
        :running-task-ids="runningTaskIds"
        @open="store.selectTask"
        @attach="attach"
        @create="openCreate"
        @remove="remove"
      >
        <template #progress><EpicProgressPanel :progress="progress" :children="children" /></template>
      </EpicTaskList>
      <EpicDescription class="min-h-96 shrink-0 border-t border-border bg-surface @min-[44rem]/epic:min-h-0 @min-[44rem]/epic:border-t-0 @min-[44rem]/epic:border-l" />
    </div>

    <Transition name="dialog">
      <RecordDialog v-if="creating" :draft="creating" @close="creating = null" />
    </Transition>
  </section>
</template>
