import type { Task } from '@/features/catalog/model/catalog'
import type { OpenPlace, OpenTask } from '@/features/workingset/model/working-set'
import type { ProjectId, TaskId } from '@/model/branded'

export interface WorkingSetSnapshot {
  readonly openTasks: readonly OpenTask[]
  readonly places: readonly OpenPlace[]
  readonly currentPlace: OpenPlace | null
  readonly previousPlace: OpenPlace | null
}

export function relocateMovedTasks(state: WorkingSetSnapshot, tasks: readonly Task[]): WorkingSetSnapshot | null {
  const projectByTask = new Map<TaskId, ProjectId>(tasks.map((task) => [task.id, task.projectId]))
  if (!hasMovedTask(state, projectByTask)) return null
  return {
    openTasks: state.openTasks.map((entry) => relocatedOpenTask(entry, projectByTask)),
    places: state.places.map((place) => relocatedRememberedPlace(place, state.openTasks, projectByTask)),
    currentPlace: relocatedVisit(state.currentPlace, projectByTask),
    previousPlace: relocatedVisit(state.previousPlace, projectByTask)
  }
}

function hasMovedTask(state: WorkingSetSnapshot, projectByTask: ReadonlyMap<TaskId, ProjectId>): boolean {
  return (
    state.openTasks.some((entry) => movedOutOf(entry.taskId, entry.projectId, projectByTask)) ||
    state.places.some((place) => place.taskId !== null && movedOutOf(place.taskId, place.projectId, projectByTask)) ||
    (state.currentPlace?.taskId != null && movedOutOf(state.currentPlace.taskId, state.currentPlace.projectId, projectByTask)) ||
    (state.previousPlace?.taskId != null && movedOutOf(state.previousPlace.taskId, state.previousPlace.projectId, projectByTask))
  )
}

function movedOutOf(taskId: TaskId, projectId: ProjectId, projectByTask: ReadonlyMap<TaskId, ProjectId>): boolean {
  const actual = projectByTask.get(taskId)
  return actual !== undefined && actual !== projectId
}

function relocatedOpenTask(entry: OpenTask, projectByTask: ReadonlyMap<TaskId, ProjectId>): OpenTask {
  const actual = projectByTask.get(entry.taskId)
  return actual !== undefined && actual !== entry.projectId ? { taskId: entry.taskId, projectId: actual } : entry
}

function relocatedRememberedPlace(
  place: OpenPlace,
  openTasks: readonly OpenTask[],
  projectByTask: ReadonlyMap<TaskId, ProjectId>
): OpenPlace {
  if (place.taskId === null || !movedOutOf(place.taskId, place.projectId, projectByTask)) return place
  return {
    projectId: place.projectId,
    taskId: landingInFormerProject(openTasks, place.projectId, place.taskId, projectByTask)
  }
}

function landingInFormerProject(
  openTasks: readonly OpenTask[],
  projectId: ProjectId,
  leavingTaskId: TaskId,
  projectByTask: ReadonlyMap<TaskId, ProjectId>
): TaskId | null {
  const former = openTasks.filter((entry) => entry.projectId === projectId).map((entry) => entry.taskId)
  const index = former.indexOf(leavingTaskId)
  if (index === -1) return null
  const stays = (taskId: TaskId): boolean => !movedOutOf(taskId, projectId, projectByTask)
  return former.slice(index + 1).find(stays) ?? former.slice(0, index).reverse().find(stays) ?? null
}

function relocatedVisit(place: OpenPlace | null, projectByTask: ReadonlyMap<TaskId, ProjectId>): OpenPlace | null {
  if (!place || place.taskId === null) return place
  const actual = projectByTask.get(place.taskId)
  return actual !== undefined && actual !== place.projectId ? { projectId: actual, taskId: place.taskId } : place
}
