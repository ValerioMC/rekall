import { dateKey } from './month-grid'
import type { Task } from '@/features/catalog/model/catalog'
import type { TimeEntry } from '@/features/time/model/time-entry'
import type { ProjectId, TaskId } from '@/model/branded'

export interface DaySummaryRow {
  readonly taskId: TaskId
  readonly taskTitle: string
  readonly anchor: string
  readonly projectId: ProjectId | null
  readonly projectLabel: string
  readonly projectTitle: string
  readonly companyName: string | null
  readonly totalSeconds: number
  readonly isRunning: boolean
}

export function summarizeByDay(
  entries: readonly TimeEntry[],
  tasks: readonly Task[],
  nowMs: number
): Map<string, DaySummaryRow[]> {
  const taskById = new Map(tasks.map((task) => [task.id, task]))
  const byDay = new Map<string, Map<TaskId, DaySummaryRow>>()

  for (const entry of entries) {
    const day = dateKey(new Date(entry.startedAt))
    const end = entry.stoppedAt ? Date.parse(entry.stoppedAt) : nowMs
    const seconds = (end - Date.parse(entry.startedAt)) / 1000
    const isRunning = entry.stoppedAt === null

    let dayTasks = byDay.get(day)
    if (!dayTasks) {
      dayTasks = new Map()
      byDay.set(day, dayTasks)
    }

    const existing = dayTasks.get(entry.taskId)
    const task = taskById.get(entry.taskId)
    dayTasks.set(entry.taskId, {
      taskId: entry.taskId,
      taskTitle: entry.taskTitle,
      anchor: entry.anchor,
      projectId: task?.projectId ?? null,
      projectLabel: entry.projectLabel,
      projectTitle: task?.projectTitle ?? entry.projectLabel,
      companyName: task?.companyName ?? null,
      totalSeconds: (existing?.totalSeconds ?? 0) + seconds,
      isRunning: (existing?.isRunning ?? false) || isRunning
    })
  }

  const result = new Map<string, DaySummaryRow[]>()
  for (const [day, dayTasks] of byDay) {
    result.set(
      day,
      [...dayTasks.values()].sort((a, b) => b.totalSeconds - a.totalSeconds)
    )
  }
  return result
}
