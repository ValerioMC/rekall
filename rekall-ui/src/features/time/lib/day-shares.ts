import type { DaySummaryRow } from './day-summary'

export function totalSeconds(rows: readonly DaySummaryRow[]): number {
  return rows.reduce((sum, row) => sum + row.totalSeconds, 0)
}

export interface DayProject {
  /** The project's id, or the task's when the task has no project the catalog still knows. */
  readonly id: string
  readonly title: string
  readonly companyName: string | null
  readonly seconds: number
  readonly rows: readonly DaySummaryRow[]
}

/** A day's tasks grouped by project, the project that took longest first. */
export function dayProjects(rows: readonly DaySummaryRow[]): DayProject[] {
  const byProject = new Map<string, DaySummaryRow[]>()
  for (const row of rows) {
    const id = row.projectId ?? row.taskId
    byProject.set(id, [...(byProject.get(id) ?? []), row])
  }
  return [...byProject.entries()]
    .map(([id, own]) => ({
      id,
      title: own[0]!.projectTitle,
      companyName: own[0]!.companyName,
      seconds: totalSeconds(own),
      rows: own
    }))
    .sort((a, b) => b.seconds - a.seconds)
}
