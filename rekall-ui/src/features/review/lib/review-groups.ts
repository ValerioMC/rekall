import type { ReviewItem } from '@/features/catalog/model/review'
import type { TaskId } from '@/model/branded'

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
