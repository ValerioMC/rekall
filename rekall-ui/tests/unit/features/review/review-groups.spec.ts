import { describe, expect, it } from 'vitest'
import { groupByTask } from '@/features/review/lib/review-groups'
import type { ReviewItem } from '@/features/catalog/model/review'
import type { TaskId, TaskStepId } from '@/model/branded'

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
