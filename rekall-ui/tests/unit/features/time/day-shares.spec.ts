import { describe, expect, it } from 'vitest'
import { dayProjects, totalSeconds } from '@/features/time/lib/day-shares'
import type { DaySummaryRow } from '@/features/time/lib/day-summary'
import type { ProjectId, TaskId } from '@/model/branded'

function row(taskId: string, projectId: string | null, seconds: number): DaySummaryRow {
  return {
    taskId: taskId as TaskId,
    taskTitle: taskId,
    anchor: `task:${taskId}`,
    projectId: projectId as ProjectId | null,
    projectLabel: projectId ?? '',
    projectTitle: projectId ?? 'Unfiled',
    companyName: 'acme',
    totalSeconds: seconds,
    isRunning: false
  }
}

describe('dayProjects', () => {
  it('groups a day by project, the longest first, each with its tasks and its total', () => {
    const projects = dayProjects([row('a', 'vega', 600), row('b', 'beacon', 3000), row('c', 'vega', 900)])

    expect(projects.map(({ id, seconds }) => ({ id, seconds }))).toEqual([
      { id: 'beacon', seconds: 3000 },
      { id: 'vega', seconds: 1500 }
    ])
    expect(projects[1]!.rows.map((one) => one.taskId)).toEqual(['a', 'c'])
  })

  it('keeps a task with no known project as a group of its own', () => {
    expect(dayProjects([row('orphan', null, 60)]).map((project) => project.id)).toEqual(['orphan'])
  })
})

describe('totalSeconds', () => {
  it('adds every row of a day', () => {
    expect(totalSeconds([row('a', 'vega', 60), row('b', null, 40)])).toBe(100)
    expect(totalSeconds([])).toBe(0)
  })
})
