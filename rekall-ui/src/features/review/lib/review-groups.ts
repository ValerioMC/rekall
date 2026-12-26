import type { ReviewItem } from '@/features/catalog/model/review'
import type { Task } from '@/features/catalog/model/catalog'
import type { ProjectId, TaskId } from '@/model/branded'

export interface ReviewTaskGroup {
  readonly taskId: TaskId
  readonly taskTitle: string
  readonly anchor: string
  readonly items: readonly ReviewItem[]
}

/** The waiting items gathered under their task, the task with the longest-waiting claim first and each task's items in the order they came. */
export function groupByTask(items: readonly ReviewItem[]): ReviewTaskGroup[] {
  const groups = new Map<TaskId, ReviewItem[]>()
  for (const item of items) groups.set(item.taskId, [...(groups.get(item.taskId) ?? []), item])
  return [...groups.values()].map((members) => ({
    taskId: members[0]!.taskId,
    taskTitle: members[0]!.taskTitle,
    anchor: members[0]!.anchor,
    items: members
  }))
}

export interface ReviewProjectGroup {
  readonly projectId: ProjectId
  readonly projectTitle: string
  readonly companyName: string
  readonly tasks: readonly ReviewTaskGroup[]
}

export function groupByProject(
  items: readonly ReviewItem[],
  taskById: ReadonlyMap<TaskId, Pick<Task, 'projectId' | 'projectTitle' | 'companyName'>>
): ReviewProjectGroup[] {
  const projects = new Map<ProjectId, { task: Pick<Task, 'projectTitle' | 'companyName'>; items: ReviewItem[] }>()
  for (const item of items) {
    const task = taskById.get(item.taskId)
    if (!task) continue
    const project = projects.get(task.projectId)
    if (project) project.items.push(item)
    else projects.set(task.projectId, { task, items: [item] })
  }
  return [...projects].map(([projectId, { task, items }]) => ({
    projectId,
    projectTitle: task.projectTitle,
    companyName: task.companyName,
    tasks: groupByTask(items)
  }))
}

export function claimCount(project: ReviewProjectGroup): number {
  return project.tasks.reduce((sum, task) => sum + task.items.length, 0)
}
