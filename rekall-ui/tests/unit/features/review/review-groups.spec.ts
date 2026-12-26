import { describe, expect, it } from 'vitest'
import { claimCount, groupByProject, groupByTask } from '@/features/review/lib/review-groups'
import type { ReviewItem } from '@/features/catalog/model/review'
import type { ProjectId, TaskId, TaskStepId } from '@/model/branded'

function item(key: string, taskId: string, stepId: string | null = key): ReviewItem {
  return { key, taskId: taskId as TaskId, stepId: stepId as TaskStepId | null, taskTitle: `Task ${taskId}`, stepTitle: stepId, anchor: `task:${taskId}`, claimedAt: null }
}

describe('groupByTask', () => {
  it('gathers the items of a task under it and orders tasks by their oldest claim', () => {
    const groups = groupByTask([item('a1', 'A'), item('b1', 'B'), item('a2', 'A')])

    expect(groups.map((group) => group.taskId)).toEqual(['A', 'B'])
    expect(groups[0]!.items.map((entry) => entry.key)).toEqual(['a1', 'a2'])
  })

  it('keeps a task handed in whole as a group of its own item', () => {
    const [group] = groupByTask([item('t', 'T', null)])

    expect(group!.items).toHaveLength(1)
    expect(group!.taskTitle).toBe('Task T')
  })

  it('is empty when nothing waits', () => {
    expect(groupByTask([])).toEqual([])
  })
})

describe('groupByProject', () => {
  it('groups duplicate project names by ID, preserving first-claim order for projects and tasks', () => {
    const east = { projectId: 'east' as ProjectId, projectTitle: 'Atlas', companyName: 'Northwind' }
    const west = { projectId: 'west' as ProjectId, projectTitle: 'Atlas', companyName: 'Fieldwork' }
    const tasks = new Map<TaskId, typeof east>([['A' as TaskId, east], ['B' as TaskId, west], ['C' as TaskId, east]])
    const queue = [item('a1', 'A'), item('b1', 'B'), item('c1', 'C', null), item('a2', 'A')]

    const groups = groupByProject(queue, tasks)

    expect(groups.map((group) => [group.projectId, group.companyName])).toEqual([['east', 'Northwind'], ['west', 'Fieldwork']])
    expect(groups.map((group) => group.tasks.map((task) => task.items.map((entry) => entry.key)))).toEqual([
      [['a1', 'a2'], ['c1']], [['b1']]
    ])
    expect(groupByProject(queue.filter((entry) => entry.taskId !== 'A'), tasks).map((group) => group.projectId)).toEqual(['west', 'east'])
  })
})

describe('claimCount', () => {
  it('counts the waiting claims of every task in a project', () => {
    const project = { projectId: 'east' as ProjectId, projectTitle: 'Atlas', companyName: 'Northwind' }
    const tasks = new Map<TaskId, typeof project>([['A' as TaskId, project], ['B' as TaskId, project]])

    const [group] = groupByProject([item('a1', 'A'), item('a2', 'A'), item('b1', 'B')], tasks)

    expect(claimCount(group!)).toBe(3)
  })
})
