import { describe, expect, it } from 'vitest'
import { trackedSecondsByProject, workStrip } from '@/features/catalog/lib/project-figures'
import { periodRange } from '@/features/time/lib/period'
import { task } from '../project/project-task-fixtures'
import { figures } from './project-figures-fixtures'
import type { TimeEntry } from '@/features/time/model/time-entry'
import type { ProjectId, TaskId } from '@/model/branded'

const now = new Date(2026, 8, 2, 12, 0)
const week = periodRange('week', now)

function entry(taskId: string, startedAt: Date, stoppedAt: Date | null): TimeEntry {
  return { taskId: taskId as TaskId, startedAt: startedAt.toISOString(), stoppedAt: stoppedAt?.toISOString() ?? null } as TimeEntry
}

describe('trackedSecondsByProject', () => {
  it('adds the entries of the range to their task\'s project, a running one up to now', () => {
    const tasks = [task('t1', { projectId: 'vega' as ProjectId }), task('t2', { projectId: 'vega' as ProjectId })]
    const entries = [
      entry('t1', new Date(2026, 8, 1, 9), new Date(2026, 8, 1, 10)),
      entry('t2', new Date(2026, 8, 2, 11, 30), null),
      entry('t1', new Date(2026, 7, 20, 9), new Date(2026, 7, 20, 10)),
      entry('gone', new Date(2026, 8, 1, 9), new Date(2026, 8, 1, 10))
    ]

    const seconds = trackedSecondsByProject(entries, tasks, week, now.getTime())

    expect([...seconds]).toEqual([['vega', 5400]])
  })
})

describe('workStrip', () => {
  it('adds up what the projects show, in the order the pane reads it', () => {
    const strip = workStrip([
      figures('a', { reviewing: 2, composition: { filed: 4, review: 1, active: 1, todo: 3 }, weekSeconds: 3600, tokens: 1500 }),
      figures('b', { reviewing: 1, composition: { filed: 1, review: 0, active: 2, todo: 0 }, weekSeconds: 60, tokens: 500 })
    ])

    expect(strip.map(({ label, value }) => [label, value])).toEqual([
      ['To review', '3'],
      ['In progress', '3'],
      ['Open', '3'],
      ['Done', '5'],
      ['Tracked this week', '1h 1m'],
      ['Tokens', '2k']
    ])
    expect(strip[0]!.tone).toBe('review')
    expect(strip[1]!.tone).toBe('running')
  })

  it('keeps To review and In progress untinted when their counts are zero', () => {
    const strip = workStrip([figures('a', { reviewing: 0, composition: { filed: 1, review: 0, active: 0, todo: 2 } })])

    expect(strip[0]!.tone).toBeUndefined()
    expect(strip[1]!.tone).toBeUndefined()
  })
})
