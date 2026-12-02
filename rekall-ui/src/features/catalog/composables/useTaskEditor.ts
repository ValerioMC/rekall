import { ref } from 'vue'
import { taskDraft, type RecordDraft } from '@/features/catalog/model/record-draft'
import type { Task } from '@/features/catalog/model/catalog'
import { useConsoleStore } from '@/stores/console.store'
import type { ProjectId } from '@/model/branded'

export interface TaskCreation {
  readonly projectId?: ProjectId
  readonly title?: string
}

const editing = ref<RecordDraft | null>(null)

/** The record dialog has one task draft for the whole console, so any page can open it. */
export function useTaskEditor() {
  function beginCreate(creation: TaskCreation = {}): void {
    const store = useConsoleStore()
    const projectId =
      creation.projectId ?? store.scopeProject ?? store.selectedTask?.projectId ?? store.scopedProjects[0]?.id
    if (!projectId) return
    editing.value = taskDraft(projectId, undefined, null, creation.title)
  }

  function editTask(task: Task): void {
    editing.value = taskDraft(task.projectId, task)
  }

  function close(): void {
    editing.value = null
  }

  return { editing, beginCreate, editTask, close }
}
