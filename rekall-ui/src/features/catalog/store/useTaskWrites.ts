import {
  createTask as apiCreateTask,
  deleteTask as apiDeleteTask,
  decideTaskClaim as apiDecideTaskClaim,
  fetchTask,
  reviewTask as apiReviewTask,
  syncTaskTracker as apiSyncTaskTracker,
  updateTask as apiUpdateTask
} from '@/features/catalog/api/catalog.api'
import type { TaskInput } from '@/features/catalog/api/catalog.api'
import { convertTaskToEpic as apiConvertTaskToEpic } from '@/features/catalog/api/epic-conversion.api'
import { createQuickTask as apiCreateQuickTask } from '@/features/catalog/api/quick-task.api'
import type { QuickTaskInput, QuickTaskStarted } from '@/features/catalog/api/quick-task.api'
import type { ClaimDecision } from '@/features/review/model/claim-decision'
import type { Task } from '@/features/catalog/model/catalog'
import type { TaskReview } from '@/features/steps/model/task-step'
import type { TaskStatus } from '@/features/catalog/model/task-status'
import type { ProjectId, TagId, TaskId } from '@/model/branded'
import type { ConsoleState } from '../../../stores/console/console-state'
import type { useConsoleNavigation } from '../../../stores/console/useConsoleNavigation'
import type { useConsoleRefreshes } from '../../../stores/console/useConsoleRefreshes'
import type { useTimers } from '../../time/store/useTimers'
import { blankToNull, replaceById, trackSave, upsertById } from '../../../stores/console/rows'

/** The task as stored, with one field changed, in the shape its update takes. */
function taskInput(
  task: Task,
  change: Partial<Pick<TaskInput, 'status' | 'description' | 'tagId' | 'epicId'>>
): TaskInput {
  return {
    title: task.title,
    status: task.status,
    description: task.description,
    projectId: task.projectId,
    tagId: task.tagId,
    kind: task.kind,
    epicId: task.epicId,
    ...change
  }
}

/** Writes on a task from the console. Working on a task that is not parked resumes its timer. */
export function useTaskWrites(
  state: ConsoleState,
  navigation: ReturnType<typeof useConsoleNavigation>,
  refreshes: ReturnType<typeof useConsoleRefreshes>,
  timers: ReturnType<typeof useTimers>
) {
  const { tasks, wrapups, steps, selectedTaskId, selectedDocId, paneFocus, saveState } = state

  function storeTask(saved: Task): void {
    tasks.value = replaceById(tasks.value, saved)
  }

  async function createTask(input: TaskInput): Promise<Task> {
    const created = await apiCreateTask(input)
    tasks.value = [...tasks.value, created]
    await Promise.all([refreshes.refreshProjects(), refreshes.refreshCompanies()])
    navigation.selectTask(created.id)
    // A task is created without its description, so it opens where that is written.
    paneFocus.value = 'description'
    // Filing a task in the backlog parks it: nothing is being worked on yet.
    if (created.status !== 'BACKLOG') await timers.startTimer(created.id)
    return created
  }

  /** The server makes the task and opens its session; the task joins the list and its timer starts. */
  async function createQuickTask(projectId: ProjectId, input: QuickTaskInput): Promise<QuickTaskStarted> {
    const started = await apiCreateQuickTask(projectId, input)
    tasks.value = upsertById(tasks.value, started.task, 'last')
    await Promise.all([refreshes.refreshProjects(), refreshes.refreshCompanies()])
    await timers.startTimer(started.task.id)
    return started
  }

  async function updateTask(id: TaskId, input: TaskInput): Promise<void> {
    const saved = await apiUpdateTask(id, input)
    storeTask(saved)
    await Promise.all([
      refreshes.refreshDocuments(),
      refreshes.refreshProjects(),
      refreshes.refreshCompanies(),
      refreshes.refreshWrapups(),
      refreshes.refreshTimeEntries()
    ])
    if (saved.status !== 'DONE' && saved.status !== 'BACKLOG') await timers.resumeTimerOnWork(id)
  }

  async function deleteTask(id: TaskId): Promise<void> {
    await apiDeleteTask(id)
    tasks.value = tasks.value.filter((task) => task.id !== id)
    wrapups.value = wrapups.value.filter((wrapup) => wrapup.taskId !== id)
    steps.value = steps.value.filter((step) => step.taskId !== id)
    if (selectedTaskId.value === id) {
      selectedTaskId.value = null
      selectedDocId.value = null
      paneFocus.value = 'note'
    }
    await Promise.all([
      refreshes.refreshDocuments(),
      refreshes.refreshProjects(),
      refreshes.refreshCompanies()
    ])
  }

  async function setTaskStatus(id: TaskId, status: TaskStatus): Promise<void> {
    const task = tasks.value.find((candidate) => candidate.id === id)
    if (!task || task.status === status) return
    storeTask(await apiUpdateTask(id, taskInput(task, { status })))
    if (status === 'DONE') await refreshes.refreshTimeEntries()
  }

  async function setTaskTag(id: TaskId, tagId: TagId | null): Promise<void> {
    const task = tasks.value.find((candidate) => candidate.id === id)
    if (!task || task.tagId === tagId) return
    storeTask(await apiUpdateTask(id, taskInput(task, { tagId })))
  }

  /** Files the task under an epic, or takes it out of the one it is in with `null`. */
  async function setTaskEpic(id: TaskId, epicId: TaskId | null): Promise<void> {
    const task = tasks.value.find((candidate) => candidate.id === id)
    if (!task || task.epicId === epicId) return
    storeTask(await apiUpdateTask(id, taskInput(task, { epicId })))
  }

  /** The server turns the steps into tasks and deletes what an epic cannot hold, so everything is read again. */
  async function convertTaskToEpic(id: TaskId): Promise<void> {
    storeTask(await apiConvertTaskToEpic(id))
    steps.value = steps.value.filter((step) => step.taskId !== id)
    wrapups.value = wrapups.value.filter((wrapup) => wrapup.taskId !== id)
    await refreshes.refreshEverything()
  }

  async function saveTaskDescription(id: TaskId, description: string): Promise<void> {
    const task = tasks.value.find((candidate) => candidate.id === id)
    if (!task) return
    const next = blankToNull(description)
    if (task.description === next) return
    await trackSave(saveState, async () =>
      storeTask(await apiUpdateTask(id, taskInput(task, { description: next })))
    )
    await timers.resumeTimerOnWork(id)
  }

  /** Reads one task again from the server, for a change a session made behind the console's back. */
  async function reloadTask(id: TaskId): Promise<Task> {
    const fresh = await fetchTask(id)
    storeTask(fresh)
    return fresh
  }

  /** A refusal is kept on the task by the server, so the task is read again before the failure is rethrown. */
  async function syncTaskTracker(id: TaskId): Promise<void> {
    try {
      storeTask(await apiSyncTaskTracker(id))
    } catch (failure) {
      await reloadTask(id)
      throw failure
    }
  }

  function applyTaskReview(review: TaskReview): void {
    tasks.value = tasks.value.map((task) =>
      task.id === review.taskId
        ? {
            ...task,
            reviewState: review.reviewState,
            reviewActive: review.reviewActive,
            claimedAt: review.claimedAt,
            acceptedAt: review.acceptedAt,
            autoAccepted: review.autoAccepted,
            updatedAt: review.updatedAt ?? task.updatedAt
          }
        : task
    )
  }

  async function decideTaskClaim(id: TaskId, decision: ClaimDecision): Promise<string> {
    const saved = await apiDecideTaskClaim(id, decision)
    storeTask(saved)
    return saved.updatedAt
  }

  async function acceptTask(id: TaskId): Promise<void> {
    storeTask(await apiReviewTask(id, 'DONE'))
    await timers.rereadTimerStoppedByAccept(id)
  }

  /** Returns a task handed in whole to its session: its review line goes back to open. */
  async function sendBackTask(id: TaskId): Promise<void> {
    storeTask(await apiReviewTask(id, 'OPEN'))
  }

  /** A session created a task. Nothing is selected: the reader stays where they were. */
  async function applyTaskCreated(): Promise<void> {
    await Promise.all([refreshes.refreshTasks(), refreshes.refreshProjects(), refreshes.refreshCompanies()])
  }

  return {
    createTask,
    createQuickTask,
    updateTask,
    deleteTask,
    setTaskStatus,
    setTaskTag,
    setTaskEpic,
    convertTaskToEpic,
    saveTaskDescription,
    reloadTask,
    syncTaskTracker,
    applyTaskReview,
    applyTaskCreated,
    decideTaskClaim,
    acceptTask,
    sendBackTask
  }
}
